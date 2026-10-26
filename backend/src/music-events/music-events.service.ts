import { HttpStatus, Injectable, Logger, Optional } from '@nestjs/common';
import {
  MusicEventStatus,
  MusicEventVisibility,
  Prisma,
  TrackSuggestionStatus,
  VotingLicense,
} from '../generated/prisma/client.js';
import { AppException } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { CreateEventInvitationDto } from './dto/create-event-invitation.dto.js';
import { CreateMusicEventDto } from './dto/create-music-event.dto.js';
import { CreateTrackSuggestionDto } from './dto/create-track-suggestion.dto.js';
import { UpdateMusicEventDto } from './dto/update-music-event.dto.js';
import { VoteLocationDto } from './dto/vote-location.dto.js';
import { VotingSettingsDto } from './dto/voting-settings.dto.js';

const eventSelect = {
  id: true,
  title: true,
  description: true,
  visibility: true,
  status: true,
  votingLicense: true,
  latitude: true,
  longitude: true,
  radiusKm: true,
  votingStartsAt: true,
  votingEndsAt: true,
  playbackVersion: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.MusicEventSelect;
type EventSettings = Prisma.MusicEventGetPayload<{
  select: typeof eventSelect;
}>;
type AccessibleEvent = EventSettings & { ownerId: string };
const queueOrder = [
  { votes: { _count: 'desc' } },
  { createdAt: 'asc' },
  { id: 'asc' },
] satisfies Prisma.TrackSuggestionOrderByWithRelationInput[];

@Injectable()
export class MusicEventsService {
  private readonly logger = new Logger(MusicEventsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly realtime: RealtimeService = new RealtimeService(),
  ) {}

  async createEvent(userId: string, dto: CreateMusicEventDto) {
    const title = this.text(dto.title, 'Event title');
    const description =
      dto.description === undefined
        ? undefined
        : this.text(dto.description, 'Description', true);
    const settings = this.settingsData(dto);
    this.validateSettings({ votingLicense: VotingLicense.OPEN, ...settings });
    const event = await this.prisma.musicEvent.create({
      data: {
        title,
        description,
        visibility: dto.visibility ?? MusicEventVisibility.PUBLIC,
        ownerId: userId,
        ...settings,
      },
      select: eventSelect,
    });
    return { data: { event } };
  }

  async listEvents(userId: string, requestedLimit = 50) {
    const events = await this.prisma.musicEvent.findMany({
      where: this.accessWhere(userId),
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: this.limit(requestedLimit),
      select: eventSelect,
    });
    return { data: { events } };
  }

  async getEvent(eventId: string, userId: string) {
    return {
      data: {
        event: this.publicEvent(
          await this.findAccessibleEvent(eventId, userId),
        ),
      },
    };
  }

  async updateEvent(eventId: string, userId: string, dto: UpdateMusicEventDto) {
    if (!Object.values(dto).some((value) => value !== undefined))
      throw this.invalid('Provide at least one field to update.');
    const event = await this.prisma.$transaction(async (tx) => {
      await this.lockEvent(tx, eventId);
      const existing = await this.requireOwner(tx, eventId, userId);
      const settings = this.settingsData(dto);
      this.validateSettings({ ...existing, ...settings });
      const closing =
        dto.status === MusicEventStatus.CLOSED &&
        existing.status !== MusicEventStatus.CLOSED;
      if (closing)
        await tx.trackSuggestion.updateMany({
          where: { eventId, status: TrackSuggestionStatus.PLAYING },
          data: { status: TrackSuggestionStatus.PLAYED },
        });
      return tx.musicEvent.update({
        where: { id: eventId },
        data: {
          ...settings,
          ...(dto.title !== undefined && {
            title: this.text(dto.title, 'Event title'),
          }),
          ...(dto.description !== undefined && {
            description: this.text(dto.description, 'Description', true),
          }),
          ...(dto.visibility !== undefined && { visibility: dto.visibility }),
          ...(dto.status !== undefined && { status: dto.status }),
          ...(closing && { playbackVersion: { increment: 1 } }),
        },
        select: eventSelect,
      });
    });
    this.realtime.eventUpdated({
      eventId,
      reason: 'event.updated',
      actorId: userId,
      playbackVersion: event?.playbackVersion,
    });
    if (dto.visibility === MusicEventVisibility.PRIVATE) {
      await this.restrictRealtimeRoom(eventId);
    }
    return { data: { event } };
  }

  async deleteEvent(eventId: string, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockEvent(tx, eventId);
      await this.requireOwner(tx, eventId, userId);
      await tx.musicEvent.delete({ where: { id: eventId } });
    });
    this.realtime.eventDeleted(eventId, userId);
    return { data: { deleted: true } };
  }

  async inviteUser(
    eventId: string,
    userId: string,
    dto: CreateEventInvitationDto,
  ) {
    try {
      const invitation = await this.prisma.$transaction(async (tx) => {
        await this.lockEvent(tx, eventId);
        await this.requireOwner(tx, eventId, userId);
        if (dto.inviteeId === userId)
          throw this.forbidden('The owner cannot invite themselves.');
        if (
          !(await tx.user.findUnique({
            where: { id: dto.inviteeId },
            select: { id: true },
          }))
        )
          throw this.notFound('Invitee not found.');
        return tx.eventInvitation.create({
          data: { eventId, inviteeId: dto.inviteeId, invitedById: userId },
          select: {
            id: true,
            eventId: true,
            inviteeId: true,
            invitedById: true,
            createdAt: true,
          },
        });
      });
      this.realtime.eventInvited(eventId, dto.inviteeId, userId);
      return { data: { invitation } };
    } catch (error) {
      this.mapDuplicate(error, 'This user is already invited to the event.');
    }
  }

  async revokeInvitation(eventId: string, inviteeId: string, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockEvent(tx, eventId);
      await this.requireOwner(tx, eventId, userId);
      if (
        !(
          await tx.eventInvitation.deleteMany({ where: { eventId, inviteeId } })
        ).count
      )
        throw this.notFound('Invitation not found.');
    });
    await this.restrictRealtimeRoom(eventId);
    return { data: { deleted: true } };
  }

  async suggestTrack(
    eventId: string,
    userId: string,
    dto: CreateTrackSuggestionDto,
  ) {
    const title = this.text(dto.title, 'Track title');
    const artist =
      dto.artist === undefined
        ? undefined
        : this.text(dto.artist, 'Track artist', true);
    const track = await this.prisma.$transaction(async (tx) => {
      await this.lockEvent(tx, eventId);
      this.assertOpen(await this.findAccessibleEvent(eventId, userId, tx));
      return tx.trackSuggestion.create({
        data: {
          eventId,
          suggestedById: userId,
          title,
          artist,
          durationSeconds: dto.durationSeconds,
          sourceUrl: dto.sourceUrl,
        },
      });
    });
    this.realtime.eventUpdated({
      eventId,
      reason: 'track.suggested',
      actorId: userId,
      trackId: track.id,
    });
    return { data: { track } };
  }

  async listQueuedTracks(eventId: string, userId: string, requestedLimit = 50) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockEvent(tx, eventId);
      await this.findAccessibleEvent(eventId, userId, tx);
      return {
        data: { tracks: await this.queue(tx, eventId, userId, requestedLimit) },
      };
    });
  }

  async getState(eventId: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockEvent(tx, eventId);
      const event = await this.findAccessibleEvent(eventId, userId, tx);
      const currentTrack = await tx.trackSuggestion.findFirst({
        where: { eventId, status: TrackSuggestionStatus.PLAYING },
      });
      const tracks = await this.queue(tx, eventId, userId, 100);
      return {
        data: {
          event: this.publicEvent(event),
          currentTrack,
          tracks,
          refreshIntervalMs: 5000,
        },
      };
    });
  }

  async voteForTrack(
    eventId: string,
    trackId: string,
    userId: string,
    location: VoteLocationDto = {},
  ) {
    try {
      const vote = await this.prisma.$transaction(async (tx) => {
        await this.lockEvent(tx, eventId);
        const event = await this.findAccessibleEvent(eventId, userId, tx);
        this.assertOpen(event);
        await this.assertCanVote(tx, event, userId, location);
        await this.requireQueuedTrack(tx, eventId, trackId);
        return tx.trackVote.create({
          data: { trackId, userId },
          select: { id: true, trackId: true, userId: true, createdAt: true },
        });
      });
      this.realtime.eventUpdated({
        eventId,
        reason: 'vote.added',
        actorId: userId,
        trackId,
      });
      return { data: { vote } };
    } catch (error) {
      this.mapDuplicate(error, 'You have already voted for this track.');
    }
  }

  async removeVote(eventId: string, trackId: string, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockEvent(tx, eventId);
      this.assertOpen(await this.findAccessibleEvent(eventId, userId, tx));
      await this.requireQueuedTrack(tx, eventId, trackId);
      if (
        !(await tx.trackVote.deleteMany({ where: { trackId, userId } })).count
      )
        throw this.notFound('Vote not found for this event and track.');
    });
    this.realtime.eventUpdated({
      eventId,
      reason: 'vote.removed',
      actorId: userId,
      trackId,
    });
    return { data: { deleted: true } };
  }

  async removeTrack(eventId: string, trackId: string, userId: string) {
    const track = await this.prisma.$transaction(async (tx) => {
      await this.lockEvent(tx, eventId);
      await this.requireOwner(tx, eventId, userId);
      await this.requireQueuedTrack(tx, eventId, trackId);
      return tx.trackSuggestion.update({
        where: { id: trackId },
        data: { status: TrackSuggestionStatus.REMOVED },
      });
    });
    this.realtime.eventUpdated({
      eventId,
      reason: 'track.removed',
      actorId: userId,
      trackId,
    });
    return { data: { track } };
  }

  async advancePlayback(
    eventId: string,
    userId: string,
    expectedPlaybackVersion: number,
  ) {
    const result = await this.prisma.$transaction(async (tx) => {
      await this.lockEvent(tx, eventId);
      const event = await this.requireOwner(tx, eventId, userId);
      this.assertOpen(event);
      if (event.playbackVersion !== expectedPlaybackVersion)
        throw new AppException(
          ErrorCode.RESOURCE_ALREADY_EXISTS,
          'Playback changed. Refresh state before advancing.',
          HttpStatus.CONFLICT,
        );
      await tx.trackSuggestion.updateMany({
        where: { eventId, status: TrackSuggestionStatus.PLAYING },
        data: { status: TrackSuggestionStatus.PLAYED },
      });
      const next = await tx.trackSuggestion.findFirst({
        where: { eventId, status: TrackSuggestionStatus.QUEUED },
        orderBy: queueOrder,
      });
      const currentTrack = next
        ? await tx.trackSuggestion.update({
            where: { id: next.id },
            data: { status: TrackSuggestionStatus.PLAYING },
          })
        : null;
      const updated = await tx.musicEvent.update({
        where: { id: eventId },
        data: { playbackVersion: { increment: 1 } },
        select: { playbackVersion: true },
      });
      return { currentTrack, playbackVersion: updated.playbackVersion };
    });
    this.realtime.eventUpdated({
      eventId,
      reason: 'playback.advanced',
      actorId: userId,
      trackId: result.currentTrack?.id,
      playbackVersion: result.playbackVersion,
    });
    return { data: result };
  }

  /**
   * Access check used by the realtime gateway before a socket joins an event
   * room. Applies the same visibility rule as the read routes.
   */
  async getRealtimeAccess(eventId: string, userId: string) {
    const event = await this.findAccessibleEvent(eventId, userId);
    return { playbackVersion: event.playbackVersion, status: event.status };
  }

  /**
   * Evicts sockets that can no longer read a PRIVATE event. Runs after the
   * change is committed; PUBLIC events stay readable by everyone.
   */
  private async restrictRealtimeRoom(eventId: string) {
    try {
      const event = await this.prisma.musicEvent.findUnique({
        where: { id: eventId },
        select: {
          visibility: true,
          ownerId: true,
          invitations: { select: { inviteeId: true } },
        },
      });
      if (!event) return;
      const allowed =
        event.visibility === MusicEventVisibility.PUBLIC
          ? null
          : new Set([
              event.ownerId,
              ...event.invitations.map(({ inviteeId }) => inviteeId),
            ]);
      await this.realtime.restrictRoom('event', eventId, allowed);
    } catch (error) {
      // The change is already committed; never fail the request over realtime.
      this.logger.warn(
        `Failed to restrict realtime room for event ${eventId}: ${String(error)}`,
      );
    }
  }

  private async queue(
    tx: Prisma.TransactionClient,
    eventId: string,
    userId: string,
    limit: number,
  ) {
    const tracks = await tx.trackSuggestion.findMany({
      where: { eventId, status: TrackSuggestionStatus.QUEUED },
      orderBy: queueOrder,
      take: this.limit(limit),
      include: {
        _count: { select: { votes: true } },
        votes: { where: { userId }, select: { id: true } },
      },
    });
    return tracks.map(({ _count, votes, ...track }) => ({
      ...track,
      voteCount: _count.votes,
      hasVoted: votes.length > 0,
    }));
  }

  private async requireQueuedTrack(
    tx: Prisma.TransactionClient,
    eventId: string,
    id: string,
  ) {
    const track = await tx.trackSuggestion.findFirst({
      where: { id, eventId, status: TrackSuggestionStatus.QUEUED },
      select: { id: true },
    });
    if (!track) throw this.notFound('Queued track not found for this event.');
    return track;
  }

  private async requireOwner(
    tx: Prisma.TransactionClient,
    eventId: string,
    userId: string,
  ) {
    const event = await tx.musicEvent.findFirst({
      where: { id: eventId, ownerId: userId },
      select: { ...eventSelect, ownerId: true },
    });
    if (!event) throw this.notFound('Event not found.');
    return event;
  }

  private async assertCanVote(
    tx: Prisma.TransactionClient,
    event: AccessibleEvent,
    userId: string,
    location: VoteLocationDto,
  ) {
    if (
      event.votingLicense === VotingLicense.INVITED_ONLY &&
      event.ownerId !== userId
    ) {
      if (
        !(await tx.eventInvitation.findUnique({
          where: {
            eventId_inviteeId: { eventId: event.id, inviteeId: userId },
          },
        }))
      )
        throw this.forbidden('Only invited users can vote.');
    }
    if (event.votingLicense !== VotingLicense.GEO_TEMPORAL) return;
    this.validateSettings(event);
    const now = Date.now();
    if (
      now < event.votingStartsAt!.getTime() ||
      now >= event.votingEndsAt!.getTime()
    )
      throw this.forbidden('Voting is outside the configured time window.');
    const { latitude, longitude } = location;
    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    )
      throw this.invalid('Valid numeric latitude and longitude are required.');
    const radians = (degrees: number) => (degrees * Math.PI) / 180;
    const a =
      Math.sin(radians(latitude - event.latitude!) / 2) ** 2 +
      Math.cos(radians(event.latitude!)) *
        Math.cos(radians(latitude)) *
        Math.sin(radians(longitude - event.longitude!) / 2) ** 2;
    const distance =
      6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
    if (distance > event.radiusKm!)
      throw this.forbidden('You are outside the voting area.');
  }

  private settingsData(dto: VotingSettingsDto) {
    return {
      ...(dto.votingLicense !== undefined && {
        votingLicense: dto.votingLicense,
      }),
      ...(dto.latitude !== undefined && { latitude: dto.latitude }),
      ...(dto.longitude !== undefined && { longitude: dto.longitude }),
      ...(dto.radiusKm !== undefined && { radiusKm: dto.radiusKm }),
      ...(dto.votingStartsAt !== undefined && {
        votingStartsAt: new Date(dto.votingStartsAt),
      }),
      ...(dto.votingEndsAt !== undefined && {
        votingEndsAt: new Date(dto.votingEndsAt),
      }),
    };
  }

  private validateSettings(settings: Partial<EventSettings>) {
    if (settings.votingLicense !== VotingLicense.GEO_TEMPORAL) return;
    if (
      typeof settings.latitude !== 'number' ||
      !Number.isFinite(settings.latitude) ||
      Math.abs(settings.latitude) > 90 ||
      typeof settings.longitude !== 'number' ||
      !Number.isFinite(settings.longitude) ||
      Math.abs(settings.longitude) > 180 ||
      typeof settings.radiusKm !== 'number' ||
      !Number.isFinite(settings.radiusKm) ||
      settings.radiusKm < 0.01 ||
      !(settings.votingStartsAt instanceof Date) ||
      !Number.isFinite(settings.votingStartsAt.getTime()) ||
      !(settings.votingEndsAt instanceof Date) ||
      !Number.isFinite(settings.votingEndsAt.getTime()) ||
      settings.votingStartsAt >= settings.votingEndsAt
    )
      throw this.invalid(
        'GEO_TEMPORAL requires valid coordinates, radiusKm >= 0.01 and a start before its end.',
      );
  }

  private assertOpen(event: Pick<EventSettings, 'status'>) {
    if (event.status !== MusicEventStatus.OPEN)
      throw this.forbidden('The event is closed.');
  }
  private async lockEvent(tx: Prisma.TransactionClient, eventId: string) {
    await tx.$queryRaw<
      { id: string }[]
    >`SELECT "id" FROM "MusicEvent" WHERE "id" = ${eventId} FOR UPDATE`;
  }
  private accessWhere(userId: string): Prisma.MusicEventWhereInput {
    return {
      OR: [
        { visibility: MusicEventVisibility.PUBLIC },
        { ownerId: userId },
        { invitations: { some: { inviteeId: userId } } },
      ],
    };
  }
  private async findAccessibleEvent(
    eventId: string,
    userId: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const event = await client.musicEvent.findFirst({
      where: { id: eventId, ...this.accessWhere(userId) },
      select: { ...eventSelect, ownerId: true },
    });
    if (!event) throw this.notFound('Event not found.');
    return event;
  }
  private publicEvent(event: AccessibleEvent) {
    const { ownerId: _ownerId, ...publicEvent } = event;
    return publicEvent;
  }
  private text(value: string, label: string, allowEmpty = false) {
    if (typeof value !== 'string' || (!allowEmpty && !value.trim()))
      throw this.invalid(`${label} must be a non-empty string.`);
    return value.trim();
  }
  private limit(value: number) {
    return Math.min(Math.max(value, 1), 100);
  }
  private notFound(message: string) {
    return new AppException(ErrorCode.NOT_FOUND, message, HttpStatus.NOT_FOUND);
  }
  private forbidden(message: string) {
    return new AppException(ErrorCode.FORBIDDEN, message, HttpStatus.FORBIDDEN);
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
    )
      throw new AppException(
        ErrorCode.RESOURCE_ALREADY_EXISTS,
        message,
        HttpStatus.CONFLICT,
      );
    throw error;
  }
}
