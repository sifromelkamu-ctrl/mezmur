-- AlterTable: audioUrl becomes optional (an R2-backed submission track sets
-- audioStorageKey instead, same split as Track.audioStorageKey) and gains
-- the matching storage-key column. Existing rows are untouched — every
-- current row already has audioUrl set, so this is a pure widening.
ALTER TABLE "song_submission_tracks" ALTER COLUMN "audioUrl" DROP NOT NULL;
ALTER TABLE "song_submission_tracks" ADD COLUMN "audioStorageKey" TEXT;
