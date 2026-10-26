CREATE TYPE "VotingLicense" AS ENUM ('OPEN', 'INVITED_ONLY', 'GEO_TEMPORAL');
ALTER TYPE "TrackSuggestionStatus" ADD VALUE 'PLAYING';

ALTER TABLE "MusicEvent"
  ADD COLUMN "votingLicense" "VotingLicense" NOT NULL DEFAULT 'OPEN',
  ADD COLUMN "latitude" DOUBLE PRECISION,
  ADD COLUMN "longitude" DOUBLE PRECISION,
  ADD COLUMN "radiusKm" DOUBLE PRECISION,
  ADD COLUMN "votingStartsAt" TIMESTAMP(3),
  ADD COLUMN "votingEndsAt" TIMESTAMP(3),
  ADD COLUMN "playbackVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "TrackSuggestion" ADD COLUMN "sourceUrl" TEXT;

ALTER TABLE "MusicEvent" ADD CONSTRAINT "MusicEvent_geo_settings_check" CHECK (
  "votingLicense" <> 'GEO_TEMPORAL' OR (
    "latitude" IS NOT NULL AND "latitude" BETWEEN -90 AND 90 AND
    "longitude" IS NOT NULL AND "longitude" BETWEEN -180 AND 180 AND
    "radiusKm" IS NOT NULL AND "radiusKm" >= 0.01 AND "radiusKm" < 'Infinity'::float8 AND
    "votingStartsAt" IS NOT NULL AND "votingEndsAt" IS NOT NULL AND
    "votingStartsAt" < "votingEndsAt"
  )
);
