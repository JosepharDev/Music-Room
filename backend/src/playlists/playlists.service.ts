import { HttpStatus, Injectable, Logger, Optional } from '@nestjs/common';
import {
  PlaylistEditLicense,
  PlaylistVisibility,
  Prisma,
} from '../generated/prisma/client.js';
import { AppException } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { AddPlaylistTrackDto } from './dto/add-playlist-track.dto.js';
import { CreatePlaylistInvitationDto } from './dto/create-playlist-invitation.dto.js';
import { CreatePlaylistDto } from './dto/create-playlist.dto.js';
import { MovePlaylistTrackDto } from './dto/move-playlist-track.dto.js';
import { RemovePlaylistTrackDto } from './dto/remove-playlist-track.dto.js';
import { UpdatePlaylistDto } from './dto/update-playlist.dto.js';

const playlistSelect = {
  id: true,
  title: true,
  description: true,
  visibility: true,
  editLicense: true,
  version: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PlaylistSelect;

type PlaylistSummary = Prisma.PlaylistGetPayload<{
  select: typeof playlistSelect;
}>;
type AccessiblePlaylist = PlaylistSummary & { ownerId: string };

const trackOrder = [
  { position: 'asc' },
  { id: 'asc' },
] satisfies Prisma.PlaylistTrackOrderByWithRelationInput[];

@Injectable()
export class PlaylistsService {
  private readonly logger = new Logger(PlaylistsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly realtime: RealtimeService = new RealtimeService(),
  ) {}

  async createPlaylist(userId: string, dto: CreatePlaylistDto) {
    const title = this.text(dto.title, 'Playlist title');
    const description =
      dto.description === undefined
        ? undefined
        : this.text(dto.description, 'Description', true);

    const playlist = await this.prisma.playlist.create({
      data: {
        title,
        description,
        visibility: dto.visibility ?? PlaylistVisibility.PUBLIC,
        editLicense: dto.editLicense ?? PlaylistEditLicense.OPEN,
        ownerId: userId,
      },
      select: playlistSelect,
    });

    return { data: { playlist } };
  }

  async listPlaylists(userId: string, requestedLimit = 50) {
    const playlists = await this.prisma.playlist.findMany({
      where: this.accessWhere(userId),
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: this.limit(requestedLimit),
      select: playlistSelect,
    });
    return { data: { playlists } };
  }

  async getPlaylist(playlistId: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockPlaylist(tx, playlistId);
      const playlist = await this.findAccessiblePlaylist(
        playlistId,
        userId,
        tx,
      );
      const tracks = await tx.playlistTrack.findMany({
        where: { playlistId },
        orderBy: trackOrder,
      });
      return {
        data: {
          playlist: this.publicPlaylist(playlist),
          tracks,
        },
      };
    });
  }

  async updatePlaylist(
    playlistId: string,
    userId: string,
    dto: UpdatePlaylistDto,
  ) {
    if (!Object.values(dto).some((value) => value !== undefined)) {
      throw this.invalid('Provide at least one field to update.');
    }

    const playlist = await this.prisma.$transaction(async (tx) => {
      await this.lockPlaylist(tx, playlistId);
      await this.requireOwner(tx, playlistId, userId);

      return tx.playlist.update({
        where: { id: playlistId },
        data: {
          ...(dto.title !== undefined && {
            title: this.text(dto.title, 'Playlist title'),
          }),
          ...(dto.description !== undefined && {
            description: this.text(dto.description, 'Description', true),
          }),
          ...(dto.visibility !== undefined && { visibility: dto.visibility }),
          ...(dto.editLicense !== undefined && {
            editLicense: dto.editLicense,
          }),
        },
        select: playlistSelect,
      });
    });

    this.realtime.playlistUpdated({
      playlistId,
      version: playlist?.version ?? 0,
      reason: 'playlist.updated',
      actorId: userId,
    });
    if (dto.visibility === PlaylistVisibility.PRIVATE) {
      await this.restrictRealtimeRoom(playlistId);
    }

    return { data: { playlist } };
  }

  async deletePlaylist(playlistId: string, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockPlaylist(tx, playlistId);
      await this.requireOwner(tx, playlistId, userId);
      await tx.playlist.delete({ where: { id: playlistId } });
    });
    this.realtime.playlistDeleted(playlistId, userId);
    return { data: { deleted: true } };
  }

  async inviteUser(
    playlistId: string,
    userId: string,
    dto: CreatePlaylistInvitationDto,
  ) {
    try {
      const invitation = await this.prisma.$transaction(async (tx) => {
        await this.lockPlaylist(tx, playlistId);
        await this.requireOwner(tx, playlistId, userId);
        if (dto.inviteeId === userId) {
          throw this.forbidden('The owner cannot invite themselves.');
        }
        const invitee = await tx.user.findUnique({
          where: { id: dto.inviteeId },
          select: { id: true },
        });
        if (!invitee) {
          throw this.notFound('Invitee not found.');
        }

        return tx.playlistInvitation.create({
          data: {
            playlistId,
            inviteeId: dto.inviteeId,
            invitedById: userId,
          },
          select: {
            id: true,
            playlistId: true,
            inviteeId: true,
            invitedById: true,
            createdAt: true,
          },
        });
      });
      this.realtime.playlistInvited(playlistId, dto.inviteeId, userId);
      return { data: { invitation } };
    } catch (error) {
      this.mapDuplicate(error, 'This user is already invited to the playlist.');
    }
  }

  async revokeInvitation(
    playlistId: string,
    inviteeId: string,
    userId: string,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockPlaylist(tx, playlistId);
      await this.requireOwner(tx, playlistId, userId);
      const deleted = await tx.playlistInvitation.deleteMany({
        where: { playlistId, inviteeId },
      });
      if (!deleted.count) {
        throw this.notFound('Invitation not found.');
      }
    });
    await this.restrictRealtimeRoom(playlistId);
    return { data: { deleted: true } };
  }

  async listTracks(playlistId: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockPlaylist(tx, playlistId);
      const playlist = await this.findAccessiblePlaylist(
        playlistId,
        userId,
        tx,
      );
      const tracks = await tx.playlistTrack.findMany({
        where: { playlistId },
        orderBy: trackOrder,
      });
      return {
        data: {
          tracks,
          version: playlist.version,
        },
      };
    });
  }

  async addTrack(playlistId: string, userId: string, dto: AddPlaylistTrackDto) {
    const title = this.text(dto.title, 'Track title');
    const artist =
      dto.artist === undefined
        ? undefined
        : this.text(dto.artist, 'Track artist', true);

    const result = await this.prisma.$transaction(async (tx) => {
      await this.lockPlaylist(tx, playlistId);
      const playlist = await this.findAccessiblePlaylist(
        playlistId,
        userId,
        tx,
      );
      await this.assertCanEdit(tx, playlist, userId);
      if (dto.expectedVersion !== undefined) {
        this.assertVersion(playlist.version, dto.expectedVersion);
      }

      const position = await tx.playlistTrack.count({
        where: { playlistId },
      });

      const track = await tx.playlistTrack.create({
        data: {
          playlistId,
          addedById: userId,
          position,
          title,
          artist,
          durationSeconds: dto.durationSeconds,
          sourceUrl: dto.sourceUrl,
        },
      });

      const updated = await tx.playlist.update({
        where: { id: playlistId },
        data: { version: { increment: 1 } },
        select: { version: true },
      });

      return { track, version: updated.version };
    });

    this.realtime.playlistUpdated({
      playlistId,
      version: result.version,
      reason: 'track.added',
      actorId: userId,
      trackId: result.track.id,
    });

    return { data: result };
  }

  async moveTrack(
    playlistId: string,
    trackId: string,
    userId: string,
    dto: MovePlaylistTrackDto,
  ) {
    if (
      typeof dto.targetPosition !== 'number' ||
      !Number.isInteger(dto.targetPosition) ||
      dto.targetPosition < 0
    ) {
      throw this.invalid('Target position must be a non-negative integer.');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await this.lockPlaylist(tx, playlistId);
      const playlist = await this.findAccessiblePlaylist(
        playlistId,
        userId,
        tx,
      );
      await this.assertCanEdit(tx, playlist, userId);
      this.assertVersion(playlist.version, dto.expectedVersion);

      const track = await tx.playlistTrack.findFirst({
        where: { id: trackId, playlistId },
      });
      if (!track) {
        throw this.notFound('Track not found in this playlist.');
      }

      const totalTracks = await tx.playlistTrack.count({
        where: { playlistId },
      });
      if (dto.targetPosition >= totalTracks) {
        throw this.invalid('Target position is out of bounds.');
      }

      let movedTrack = track;
      if (dto.targetPosition !== track.position) {
        if (dto.targetPosition < track.position) {
          await tx.playlistTrack.updateMany({
            where: {
              playlistId,
              position: {
                gte: dto.targetPosition,
                lt: track.position,
              },
            },
            data: { position: { increment: 1 } },
          });
        } else {
          await tx.playlistTrack.updateMany({
            where: {
              playlistId,
              position: {
                gt: track.position,
                lte: dto.targetPosition,
              },
            },
            data: { position: { decrement: 1 } },
          });
        }

        movedTrack = await tx.playlistTrack.update({
          where: { id: trackId },
          data: { position: dto.targetPosition },
        });
      }

      const updated = await tx.playlist.update({
        where: { id: playlistId },
        data: { version: { increment: 1 } },
        select: { version: true },
      });

      const tracks = await tx.playlistTrack.findMany({
        where: { playlistId },
        orderBy: trackOrder,
      });

      return {
        track: movedTrack,
        tracks,
        version: updated.version,
      };
    });

    this.realtime.playlistUpdated({
      playlistId,
      version: result.version,
      reason: 'track.moved',
      actorId: userId,
      trackId,
    });

    return { data: result };
  }

  async removeTrack(
    playlistId: string,
    trackId: string,
    userId: string,
    dto: RemovePlaylistTrackDto = {},
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      await this.lockPlaylist(tx, playlistId);
      const playlist = await this.findAccessiblePlaylist(
        playlistId,
        userId,
        tx,
      );
      await this.assertCanEdit(tx, playlist, userId);
      if (dto.expectedVersion !== undefined) {
        this.assertVersion(playlist.version, dto.expectedVersion);
      }

      const track = await tx.playlistTrack.findFirst({
        where: { id: trackId, playlistId },
        select: { id: true, position: true },
      });
      if (!track) {
        throw this.notFound('Track not found in this playlist.');
      }

      await tx.playlistTrack.delete({
        where: { id: trackId },
      });

      await tx.playlistTrack.updateMany({
        where: {
          playlistId,
          position: { gt: track.position },
        },
        data: { position: { decrement: 1 } },
      });

      const updated = await tx.playlist.update({
        where: { id: playlistId },
        data: { version: { increment: 1 } },
        select: { version: true },
      });

      return { deleted: true, version: updated.version };
    });

    this.realtime.playlistUpdated({
      playlistId,
      version: result.version,
      reason: 'track.removed',
      actorId: userId,
      trackId,
    });

    return { data: result };
  }

  /**
   * Access check used by the realtime gateway before a socket joins a
   * playlist room. Applies the same visibility rule as the read routes.
   */
  async getRealtimeAccess(playlistId: string, userId: string) {
    const playlist = await this.findAccessiblePlaylist(playlistId, userId);
    return { version: playlist.version };
  }

  /**
   * Evicts sockets that can no longer read a PRIVATE playlist. Runs after the
   * change is committed; PUBLIC playlists stay readable by everyone.
   */
  private async restrictRealtimeRoom(playlistId: string) {
    try {
      const playlist = await this.prisma.playlist.findUnique({
        where: { id: playlistId },
        select: {
          visibility: true,
          ownerId: true,
          invitations: { select: { inviteeId: true } },
        },
      });
      if (!playlist) {
        return;
      }
      const allowed =
        playlist.visibility === PlaylistVisibility.PUBLIC
          ? null
          : new Set([
              playlist.ownerId,
              ...playlist.invitations.map(({ inviteeId }) => inviteeId),
            ]);
      await this.realtime.restrictRoom('playlist', playlistId, allowed);
    } catch (error) {
      // The change is already committed; never fail the request over realtime.
      this.logger.warn(
        `Failed to restrict realtime room for playlist ${playlistId}: ${String(error)}`,
      );
    }
  }

  private async assertCanEdit(
    tx: Prisma.TransactionClient,
    playlist: AccessiblePlaylist,
    userId: string,
  ) {
    if (
      playlist.editLicense === PlaylistEditLicense.OPEN ||
      playlist.ownerId === userId
    ) {
      return;
    }

    const invitation = await tx.playlistInvitation.findUnique({
      where: {
        playlistId_inviteeId: {
          playlistId: playlist.id,
          inviteeId: userId,
        },
      },
      select: { id: true },
    });

    if (!invitation) {
      throw this.forbidden('Only invited users can edit this playlist.');
    }
  }

  private assertVersion(actualVersion: number, expectedVersion: number) {
    if (actualVersion !== expectedVersion) {
      throw new AppException(
        ErrorCode.RESOURCE_ALREADY_EXISTS,
        'Playlist changed. Refresh state before editing.',
        HttpStatus.CONFLICT,
      );
    }
  }

  private async requireOwner(
    tx: Prisma.TransactionClient,
    playlistId: string,
    userId: string,
  ) {
    const playlist = await tx.playlist.findFirst({
      where: { id: playlistId, ownerId: userId },
      select: { ...playlistSelect, ownerId: true },
    });
    if (!playlist) {
      throw this.notFound('Playlist not found.');
    }
    return playlist;
  }

  private async lockPlaylist(
    tx: Prisma.TransactionClient,
    playlistId: string,
  ) {
    await tx.$queryRaw<
      { id: string }[]
    >`SELECT "id" FROM "Playlist" WHERE "id" = ${playlistId} FOR UPDATE`;
  }

  private accessWhere(userId: string): Prisma.PlaylistWhereInput {
    return {
      OR: [
        { visibility: PlaylistVisibility.PUBLIC },
        { ownerId: userId },
        { invitations: { some: { inviteeId: userId } } },
      ],
    };
  }

  private async findAccessiblePlaylist(
    playlistId: string,
    userId: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const playlist = await client.playlist.findFirst({
      where: { id: playlistId, ...this.accessWhere(userId) },
      select: { ...playlistSelect, ownerId: true },
    });
    if (!playlist) {
      throw this.notFound('Playlist not found.');
    }
    return playlist;
  }

  private publicPlaylist(playlist: AccessiblePlaylist) {
    const { ownerId: _ownerId, ...publicPlaylist } = playlist;
    return publicPlaylist;
  }

  private text(value: string, label: string, allowEmpty = false) {
    if (typeof value !== 'string' || (!allowEmpty && !value.trim())) {
      throw this.invalid(`${label} must be a non-empty string.`);
    }
    return value.trim();
  }

  private limit(value: number) {
    return Math.min(Math.max(value, 1), 100);
  }

  private notFound(message: string) {
    return new AppException(
      ErrorCode.NOT_FOUND,
      message,
      HttpStatus.NOT_FOUND,
    );
  }

  private forbidden(message: string) {
    return new AppException(
      ErrorCode.FORBIDDEN,
      message,
      HttpStatus.FORBIDDEN,
    );
  }

  private invalid(message: string) {
    return new AppException(
      ErrorCode.VALIDATION_ERROR,
      message,
      HttpStatus.BAD_REQUEST,
    );
  }

  private mapDuplicate(error: unknown, message: string): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new AppException(
        ErrorCode.RESOURCE_ALREADY_EXISTS,
        message,
        HttpStatus.CONFLICT,
      );
    }
    throw error;
  }
}
