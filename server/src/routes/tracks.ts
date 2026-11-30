import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { prisma } from "../prisma.js";
import { toTrackDTO } from "./artists.js";
import { createAudioPlaybackUrl, r2Configured } from "../storage/r2.js";

const router = Router();

async function canEditOwned(userId: string, ownerId: string | null): Promise<boolean> {
  if (ownerId) return ownerId === userId;
  const profile = await prisma.profile.findUnique({ where: { id: userId } });
  return profile?.role === "admin";
}

// GET /api/tracks - catalog tracks (belonging to non-user-owned artists),
// optionally filtered by ?mood=, ?language=, ?era=classic|new, or ?ids=
// (comma-separated — Home's Continue Listening resolves its handful of
// recently-played ids this way instead of ever fetching the whole catalog;
// see lib/recentlyPlayed.ts's own 12-id cap). ids bypasses mood/language/era
// entirely — a direct "give me exactly these, if they're real catalog
// tracks" lookup, same ownership/concert scope as every other mode so a
// stale/foreign id just silently doesn't resolve rather than needing its
// own validation path.
router.get("/", async (req, res) => {
  const mood = typeof req.query.mood === "string" ? req.query.mood : undefined;
  const language = typeof req.query.language === "string" ? req.query.language : undefined;
  const era = typeof req.query.era === "string" ? req.query.era : undefined;
  const ids =
    typeof req.query.ids === "string"
      ? req.query.ids
          .split(",")
          .map((id) => id.trim())
          .filter(Boolean)
      : undefined;
  const ERA_CUTOFF_YEAR = 2023;
  // "new" means newly posted to Mezmur (sorted by createdAt), not a
  // manually-curated content-year cutoff — an old recording imported today
  // still counts as a new release. "classic" is unaffected, still a
  // genuine content-year cutoff for browsing older catalog.
  const NEW_RELEASES_LIMIT = 30;

  const tracks = await prisma.track.findMany({
    where: {
      // A track with no artist link at all (an unmatched Single import, see
      // youtube/pipeline.ts) has no owner concept either — it can only ever
      // be catalog content, so it counts as "non-user-owned" here too.
      OR: [{ artist: { ownerId: null } }, { artistId: null }],
      // Concerts are a completely separate content type from every other
      // track-based surface (Continue Listening, Recommended, Random Play,
      // trending/mood/era browsing, ...) — neither a concert album's own
      // track (album.albumType) nor a standalone Concert Song
      // (isConcertSong, no album at all) ever leaks into any of them.
      // `album` being null (an unassigned single) always passes the first
      // check untouched.
      NOT: { album: { albumType: "live" } },
      isConcertSong: false,
      ...(ids ? { id: { in: ids } } : {}),
      ...(mood ? { moods: { has: mood } } : {}),
      ...(language ? { language: { equals: language, mode: "insensitive" } } : {}),
      ...(era === "classic" ? { album: { year: { lt: ERA_CUTOFF_YEAR } } } : {}),
    },
    include: { artist: true, album: true },
    orderBy: { createdAt: era === "new" ? "desc" : "asc" },
    ...(era === "new" ? { take: NEW_RELEASES_LIMIT } : {}),
  });
  res.json(tracks.map((t) => toTrackDTO(t)));
});

// GET /api/tracks/count - total catalog size, same scope as the plain
// listing above. Home's "N Songs" stat used to get this by fetching and
// counting the full listing (2878+ full track+artist+album objects just to
// read .length) — a plain count() needs none of that row hydration.
router.get("/count", async (_req, res) => {
  const count = await prisma.track.count({
    where: {
      OR: [{ artist: { ownerId: null } }, { artistId: null }],
      NOT: { album: { albumType: "live" } },
      isConcertSong: false,
    },
  });
  res.json({ count });
});

// GET /api/tracks/trending - most played tracks across all users
router.get("/trending", async (req, res) => {
  const limit = Math.min(50, Number(req.query.limit) || 12);
  const tracks = await prisma.track.findMany({
    where: {
      OR: [{ artist: { ownerId: null } }, { artistId: null }],
      NOT: { album: { albumType: "live" } },
      isConcertSong: false,
    },
    include: { artist: true, album: true },
    orderBy: { playCount: "desc" },
    take: limit,
  });
  res.json(tracks.map((t) => toTrackDTO(t)));
});

const updateTrackSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  trackNumber: z.number().int().positive().nullable().optional(),
  discNumber: z.number().int().positive().nullable().optional(),
  genre: z.string().trim().max(60).optional(),
  language: z.string().trim().max(60).optional(),
  albumId: z.string().nullable().optional(),
});

// PATCH /api/tracks/:id - metadata editor: rename, track/disc number, genre,
// language, and moving a track to a different album.
router.patch("/:id", requireAuth, async (req: AuthedRequest, res) => {
  const track = await prisma.track.findUnique({ where: { id: String(req.params.id) }, include: { artist: true } });
  if (!track) {
    res.status(404).json({ error: "Track not found" });
    return;
  }
  if (!(await canEditOwned(req.userId!, track.artist?.ownerId ?? null))) {
    res.status(403).json({ error: "You don't have permission to edit this track" });
    return;
  }
  const parsed = updateTrackSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }
  if (parsed.data.albumId) {
    const album = await prisma.album.findUnique({ where: { id: parsed.data.albumId } });
    if (!album || album.artistId !== track.artistId) {
      res.status(400).json({ error: "That album doesn't belong to this artist" });
      return;
    }
  }
  const updated = await prisma.track.update({
    where: { id: track.id },
    data: parsed.data,
    include: { artist: true, album: true },
  });
  res.json(toTrackDTO(updated));
});

// GET /api/tracks/:id/stream-url - mints the actual URL to play, checked
// server-side rather than handed out with every track in GET /api/tracks
// (which used to include a permanent public audioUrl reachable by anyone,
// logged in or not — see Track.audioStorageKey's doc comment in
// schema.prisma for the full reasoning). requireAuth alone already closes
// the "completely anonymous scraping" gap; any authenticated user — not
// just ones with an active subscription — still gets a URL back, so the
// existing preview behavior (PlayerContext stopping playback at
// PREVIEW_SECONDS) keeps working unchanged. For R2-hosted audio the URL
// itself also expires in a few hours instead of being permanent, whether or
// not the requester has full access.
router.get("/:id/stream-url", requireAuth, async (req: AuthedRequest, res) => {
  const track = await prisma.track.findUnique({ where: { id: String(req.params.id) } });
  if (!track) {
    res.status(404).json({ error: "Track not found" });
    return;
  }
  if (track.audioStorageKey) {
    if (!r2Configured) {
      res.status(500).json({ error: "Storage is not configured" });
      return;
    }
    const url = await createAudioPlaybackUrl(track.audioStorageKey);
    res.json({ url });
    return;
  }
  if (track.audioUrl) {
    res.json({ url: track.audioUrl });
    return;
  }
  res.status(404).json({ error: "This track has no audio" });
});

// POST /api/tracks/:id/play - record a play (increments the global play count)
router.post("/:id/play", async (req, res) => {
  try {
    await prisma.track.update({
      where: { id: String(req.params.id) },
      data: { playCount: { increment: 1 } },
    });
  } catch {
    // track doesn't exist (e.g. a sermon/podcast pseudo-track) - ignore silently
  }
  res.status(204).end();
});

export default router;
