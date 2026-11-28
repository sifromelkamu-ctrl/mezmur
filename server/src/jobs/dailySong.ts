import { prisma } from "../prisma.js";
import { pickedForYouIndexForUser, pushConfigured, sendPush } from "../push.js";

const DAY_MS = 24 * 60 * 60 * 1000;

// Between the daily verse (6 UTC) and Picked for You's own morning slot (9
// UTC, see pickedForYou.ts) — its own distinct touchpoint, not back-to-back
// with either.
const PUSH_HOUR_UTC = Number(process.env.DAILY_SONG_PUSH_HOUR_UTC ?? 7);
// Reuses pickedForYouIndexForUser's (userId, date, slot, poolSize) shape —
// slot just needs to differ from Picked for You's own 0/1 so the two
// notifications don't happen to always land on the same index parity for
// a given user; the exact value has no other meaning.
const DAILY_SONG_SLOT = 2;

// "Picked for You" (pickedForYou.ts) sends a generic devotional one-liner
// twice a day — no actual track recommendation exists anywhere today. This
// is the real thing: one specific song per user each morning, personalized
// the same deterministic way the daily verse and Picked for You already
// are, deep-linking straight into that song's own album/artist page.
export async function sendDailySongNotifications(): Promise<void> {
  if (!pushConfigured) {
    console.log("Daily Song push skipped: VAPID keys not configured.");
    return;
  }

  const subscriptions = await prisma.pushSubscription.findMany();
  if (subscriptions.length === 0) return;

  // Same catalog scope GET /api/tracks uses for regular browsing — concert
  // songs and concert-album tracks are deliberately excluded from every
  // listener-facing recommendation surface (see that route's own comment),
  // and a user-owned artist's tracks are that user's private content, not
  // catalog to recommend to everyone.
  const tracks = await prisma.track.findMany({
    where: {
      OR: [{ artist: { ownerId: null } }, { artistId: null }],
      NOT: { album: { albumType: "live" } },
      isConcertSong: false,
    },
    include: { artist: true, album: true },
  });
  if (tracks.length === 0) return;

  const byUser = new Map<string, typeof subscriptions>();
  for (const sub of subscriptions) {
    const list = byUser.get(sub.userId) ?? [];
    list.push(sub);
    byUser.set(sub.userId, list);
  }

  const today = new Date();
  const staleEndpoints: string[] = [];
  let sent = 0;

  for (const [userId, subs] of byUser) {
    const track = tracks[pickedForYouIndexForUser(userId, today, DAILY_SONG_SLOT, tracks.length)];
    const artistName = track.artist?.name ?? track.artistNameOverride;
    const payload = {
      title: "Today's Song",
      body: artistName ? `${track.title} — ${artistName}` : track.title,
      url: track.albumId ? `/#/album/${track.albumId}` : track.artistId ? `/#/artist/${track.artistId}` : "/#/",
    };

    for (const sub of subs) {
      const result = await sendPush(sub, payload);
      if (result === "ok") sent++;
      else if (result === "gone") staleEndpoints.push(sub.endpoint);
    }
  }

  if (staleEndpoints.length > 0) {
    await prisma.pushSubscription.deleteMany({ where: { endpoint: { in: staleEndpoints } } });
  }

  console.log(
    `Daily Song push: sent to ${sent}/${subscriptions.length} subscriptions across ${byUser.size} users` +
      (staleEndpoints.length > 0 ? `, pruned ${staleEndpoints.length} stale subscription(s)` : "")
  );
}

// Same in-process daily-timer approach as dailyVerse.ts/pickedForYou.ts —
// no separate cron infra, resets cleanly on deploy/restart.
export function startDailySongPushSchedule(): void {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), PUSH_HOUR_UTC, 0, 0, 0));
  if (next.getTime() <= now.getTime()) next.setUTCDate(next.getUTCDate() + 1);
  const initialDelay = next.getTime() - now.getTime();

  console.log(`Daily Song push scheduled for ${next.toISOString()} (in ${Math.round(initialDelay / 60000)} min), then every 24h.`);

  setTimeout(() => {
    sendDailySongNotifications().catch((err) => console.error("Daily Song push failed:", err));
    setInterval(() => {
      sendDailySongNotifications().catch((err) => console.error("Daily Song push failed:", err));
    }, DAY_MS);
  }, initialDelay);
}
