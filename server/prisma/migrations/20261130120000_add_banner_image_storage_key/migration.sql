-- AlterEnum
ALTER TYPE "MediaKind" ADD VALUE 'banner_image';

-- AlterTable: nullable storage-key column, same contract as the other
-- *StorageKey columns added in 20260822180000_add_r2_storage_keys —
-- existing bannerImageUrl values are untouched and stay authoritative for
-- every existing row until a migration job sets this.
ALTER TABLE "featured_banners" ADD COLUMN "bannerImageStorageKey" TEXT;
