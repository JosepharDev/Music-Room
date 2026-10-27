-- CreateEnum
CREATE TYPE "PlaylistVisibility" AS ENUM ('PUBLIC', 'PRIVATE');

-- CreateEnum
CREATE TYPE "PlaylistEditLicense" AS ENUM ('OPEN', 'INVITED_ONLY');

-- CreateTable
CREATE TABLE "Playlist" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "visibility" "PlaylistVisibility" NOT NULL DEFAULT 'PUBLIC',
    "editLicense" "PlaylistEditLicense" NOT NULL DEFAULT 'OPEN',
    "version" INTEGER NOT NULL DEFAULT 0,
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Playlist_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Playlist_version_non_negative_check" CHECK ("version" >= 0)
);

-- CreateTable
CREATE TABLE "PlaylistInvitation" (
    "id" TEXT NOT NULL,
    "playlistId" TEXT NOT NULL,
    "inviteeId" TEXT NOT NULL,
    "invitedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlaylistInvitation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PlaylistInvitation_distinct_users_check" CHECK ("inviteeId" <> "invitedById")
);

-- CreateTable
CREATE TABLE "PlaylistTrack" (
    "id" TEXT NOT NULL,
    "playlistId" TEXT NOT NULL,
    "addedById" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "artist" TEXT,
    "durationSeconds" INTEGER,
    "sourceUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlaylistTrack_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PlaylistTrack_position_non_negative_check" CHECK ("position" >= 0)
);

-- CreateIndex
CREATE INDEX "Playlist_ownerId_createdAt_idx" ON "Playlist"("ownerId", "createdAt");
CREATE INDEX "Playlist_visibility_createdAt_idx" ON "Playlist"("visibility", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PlaylistInvitation_playlistId_inviteeId_key" ON "PlaylistInvitation"("playlistId", "inviteeId");
CREATE INDEX "PlaylistInvitation_inviteeId_createdAt_idx" ON "PlaylistInvitation"("inviteeId", "createdAt");

-- CreateIndex
CREATE INDEX "PlaylistTrack_playlistId_position_idx" ON "PlaylistTrack"("playlistId", "position");
CREATE INDEX "PlaylistTrack_addedById_createdAt_idx" ON "PlaylistTrack"("addedById", "createdAt");

-- AddForeignKey
ALTER TABLE "Playlist" ADD CONSTRAINT "Playlist_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PlaylistInvitation" ADD CONSTRAINT "PlaylistInvitation_playlistId_fkey"
  FOREIGN KEY ("playlistId") REFERENCES "Playlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlaylistInvitation" ADD CONSTRAINT "PlaylistInvitation_inviteeId_fkey"
  FOREIGN KEY ("inviteeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlaylistInvitation" ADD CONSTRAINT "PlaylistInvitation_invitedById_fkey"
  FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PlaylistTrack" ADD CONSTRAINT "PlaylistTrack_playlistId_fkey"
  FOREIGN KEY ("playlistId") REFERENCES "Playlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlaylistTrack" ADD CONSTRAINT "PlaylistTrack_addedById_fkey"
  FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
