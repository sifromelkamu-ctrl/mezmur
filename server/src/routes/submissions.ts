import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../middleware/auth.js";
import { prisma } from "../prisma.js";
import { upload, uploadImageToStorage } from "../upload.js";
import { notifyAdminsPush, notifyUserPush } from "../push.js";
import { createAudioUploadTarget, resolveAudioUploadResult } from "../catalogImport/shared.js";

const router = Router();

// Settings > Upload Your Songs — every route here requires login (unlike
// Contact Us, a submission needs a real userId to review against and to
// show the submitter their own status).
router.use(requireAuth);

const audioUploadUrlSchema = z.object({
  // yt-dlp-style extension passthrough — the client always records audio as
  // .mp3 today, but this keeps the door open without a code change if that
  // ever changes.
  fileExt: z.string().trim().max(10).optional(),
});

// POST /api/submissions/upload-audio-url — mints a one-time signed upload
// URL for one song's audio, same "browser uploads straight to storage,
// never through this server's memory" pattern as admin.ts's /upload-track,
// and the same createAudioUploadTarget choke point that picks R2 or
// Supabase so every audio-uploading call site in the app agrees on which.
// Called once per track before the final POST /api/submissions (which only
// ever receives a provider+key reference, never raw file bytes).
router.post("/upload-audio-url", async (req: AuthedRequest, res) => {
  const parsed = audioUploadUrlSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }
  const target = await createAudioUploadTarget(parsed.data.fileExt);
  res.json({ signedUrl: target.signedUrl, provider: target.provider, key: target.key });
});

// POST /api/submissions/upload-image — artist photo, album art, or single
// artwork; small enough to buffer in memory for one request, same as every
// other image upload in the app (see upload.ts).
router.post("/upload-image", upload.single("image"), async (req: AuthedRequest, res) => {
  if (!req.file) {
    res.status(400).json({ error: "No image uploaded" });
    return;
  }
  try {
    const url = await uploadImageToStorage(req.file.buffer, req.file.mimetype);
    res.json({ url });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Image upload failed" });
  }
});

// What /upload-audio-url handed back, round-tripped through the client —
// resolveAudioUploadResult turns this into the audioUrl/audioStorageKey
// pair the track row actually saves (see SongSubmissionTrack.audioUrl's doc
// comment in schema.prisma for why it's a pair, not just a URL).
const audioRefSchema = z.object({
  provider: z.enum(["r2", "supabase"]),
  key: z.string().min(1),
});

const trackSchema = z.object({
  title: z.string().trim().min(1).max(200),
  audio: audioRefSchema,
  // Single-only — see SongSubmissionTrack.artworkUrl in schema.prisma.
  artworkUrl: z.string().url().optional(),
});

const submitSchema = z
  .object({
    type: z.enum(["single", "album"]),
    artistName: z.string().trim().min(1).max(120),
    artistPhotoUrl: z.string().url().optional(),
    albumTitle: z.string().trim().min(1).max(200).optional(),
    albumCoverUrl: z.string().url().optional(),
    submitterNote: z.string().trim().max(1000).optional(),
    confirmRights: z.literal(true, "You must confirm you have the rights to upload this music"),
    tracks: z.array(trackSchema).min(1).max(50),
  })
  .refine((v) => v.type !== "single" || (v.tracks.length === 1 && Boolean(v.tracks[0].artworkUrl)), {
    message: "A single needs exactly one song, with artwork",
  })
  .refine((v) => v.type !== "album" || (Boolean(v.albumTitle) && Boolean(v.albumCoverUrl)), {
    message: "An album needs a title and album art",
  });

// POST /api/submissions — creates the pending submission itself, once every
// file it references has already been uploaded (audio via the signed-URL
// dance above, images via /upload-image). Never touches the real catalog —
// see admin.ts's /submissions/:id/approve for the only path that does.
router.post("/", async (req: AuthedRequest, res) => {
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid input" });
    return;
  }
  const { type, artistName, artistPhotoUrl, albumTitle, albumCoverUrl, submitterNote, tracks } = parsed.data;

  const submission = await prisma.songSubmission.create({
    data: {
      userId: req.userId!,
      type,
      artistName,
      artistPhotoUrl: type === "album" ? artistPhotoUrl : undefined,
      albumTitle: type === "album" ? albumTitle : undefined,
      albumCoverUrl: type === "album" ? albumCoverUrl : undefined,
      submitterNote: submitterNote || undefined,
      tracks: {
        create: tracks.map((t, i) => ({
          title: t.title,
          position: i,
          ...resolveAudioUploadResult(t.audio),
          artworkUrl: type === "single" ? t.artworkUrl : undefined,
        })),
      },
    },
    include: { tracks: { orderBy: { position: "asc" } } },
  });

  const submittedTitle = type === "album" ? albumTitle! : tracks[0].title;

  // Fire-and-forget — both swallow their own failures (see push.ts), so
  // neither can delay or fail the response the submitter is waiting on.
  void notifyAdminsPush({
    title: "New song submission",
    body: `${artistName} — ${submittedTitle}${submitterNote ? ` · "${submitterNote}"` : ""}`,
    url: "/#/admin/submissions",
  });
  void notifyUserPush(req.userId!, {
    title: "Submission received",
    body: `Thanks for submitting "${submittedTitle}"! We'll review it soon and post it once approved.`,
    url: "/#/upload-songs",
  });
  res.status(201).json({ submission });
});

// GET /api/submissions/mine — lets a user see what happened to what they
// submitted (pending/approved/rejected), same reasoning AdminContactMessages
// mirrors the public Contact Us form.
router.get("/mine", async (req: AuthedRequest, res) => {
  const submissions = await prisma.songSubmission.findMany({
    where: { userId: req.userId! },
    orderBy: { createdAt: "desc" },
    include: { tracks: { orderBy: { position: "asc" } } },
  });
  res.json({ submissions });
});

export default router;
