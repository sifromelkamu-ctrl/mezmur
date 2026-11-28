-- Free trial: 30 days -> 4 months. Only changes the DEFAULT applied to new
-- signups going forward — existing profiles' already-computed trialEndsAt
-- values are untouched (a plain ALTER COLUMN ... SET DEFAULT never rewrites
-- existing rows). If trials already in progress or already expired should
-- also be extended, that's a separate, explicit UPDATE against existing
-- rows, not something this migration does on its own.
ALTER TABLE "profiles" ALTER COLUMN "trialEndsAt" SET DEFAULT (now() + interval '4 months');
