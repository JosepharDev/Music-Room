-- Separate migration: PostgreSQL must commit the enum value before using it.
CREATE UNIQUE INDEX "TrackSuggestion_one_playing_per_event"
ON "TrackSuggestion" ("eventId") WHERE "status" = 'PLAYING';
