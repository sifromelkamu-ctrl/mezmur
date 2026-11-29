-- GET /api/tracks (the plain, unfiltered catalog listing Home.tsx calls)
-- was measured in production taking ~10s against 2878 tracks, while every
-- similarly-shaped query (trending, artists, albums) returned in ~250-300ms.
-- Its WHERE/ORDER BY touch three columns with no supporting index at all:
-- Album.albumType (NOT: { album: { albumType: "live" } }), Track.isConcertSong
-- (isConcertSong: false), and Track.createdAt (ORDER BY).
CREATE INDEX "Album_albumType_idx" ON "Album"("albumType");
CREATE INDEX "Track_isConcertSong_idx" ON "Track"("isConcertSong");
CREATE INDEX "Track_createdAt_idx" ON "Track"("createdAt");
