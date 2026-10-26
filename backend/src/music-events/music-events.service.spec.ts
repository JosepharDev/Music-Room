import { Test, TestingModule } from '@nestjs/testing';

import {
  MusicEventStatus,
  MusicEventVisibility,
  TrackSuggestionStatus,
  VotingLicense,
} from '../generated/prisma/client.js';
import { AppException } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MusicEventsService } from './music-events.service.js';
import { UpdateMusicEventDto } from './dto/update-music-event.dto.js';
import { CreateMusicEventDto } from './dto/create-music-event.dto.js';

describe('MusicEventsService', () => {
  let service: MusicEventsService;
  const prisma = {
    musicEvent: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    user: { findUnique: vi.fn() },
    eventInvitation: {
      create: vi.fn(),
      findUnique: vi.fn(),
      deleteMany: vi.fn(),
    },
    trackSuggestion: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    trackVote: {
      create: vi.fn(),
      findFirst: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(async (callback) => callback(prisma)),
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation(async (callback) =>
      callback(prisma),
    );
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MusicEventsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(MusicEventsService);
  });

  it('rejects an empty transformed PATCH DTO with undefined class fields', async () => {
    await expect(
      service.updateEvent('event-1', 'owner', new UpdateMusicEventDto()),
    ).rejects.toBeInstanceOf(AppException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('creates public events for the authenticated owner', async () => {
    const event = { id: 'event-1', visibility: MusicEventVisibility.PUBLIC };
    prisma.musicEvent.create.mockResolvedValue(event);

    await expect(
      service.createEvent('owner-1', { title: '  Friday Room  ' }),
    ).resolves.toEqual({ data: { event } });

    expect(prisma.musicEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.not.objectContaining({
          ownerId: true,
          _count: expect.anything(),
        }),
        data: expect.objectContaining({
          title: 'Friday Room',
          ownerId: 'owner-1',
          visibility: MusicEventVisibility.PUBLIC,
        }),
      }),
    );
  });

  it('propagates unexpected Prisma errors', async () => {
    const error = new Error('database unavailable');
    prisma.musicEvent.create.mockRejectedValue(error);

    await expect(
      service.createEvent('owner-1', { title: 'Room' }),
    ).rejects.toBe(error);
  });

  it('rejects null optional event descriptions', async () => {
    await expect(
      service.createEvent('owner-1', {
        title: 'Room',
        description: null as never,
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        error: expect.objectContaining({ code: ErrorCode.VALIDATION_ERROR }),
      }),
    });
  });

  it('does not expose inaccessible private events', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue(null);

    await expect(
      service.getEvent('private-event', 'outsider'),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        error: expect.objectContaining({ code: ErrorCode.NOT_FOUND }),
      }),
    });

    expect(prisma.musicEvent.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([
            { visibility: MusicEventVisibility.PUBLIC },
            { ownerId: 'outsider' },
          ]),
        }),
      }),
    );
  });

  it('rejects suggestions for closed events', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue({
      status: MusicEventStatus.CLOSED,
    });

    await expect(
      service.suggestTrack('event-1', 'user-1', { title: 'Track' }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        error: expect.objectContaining({ code: ErrorCode.FORBIDDEN }),
      }),
    });
    expect(prisma.trackSuggestion.create).not.toHaveBeenCalled();
  });

  it('rejects null optional track artists', async () => {
    await expect(
      service.suggestTrack('event-1', 'user-1', {
        title: 'Track',
        artist: null as never,
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        error: expect.objectContaining({ code: ErrorCode.VALIDATION_ERROR }),
      }),
    });
  });

  it('maps duplicate votes to a conflict', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue({
      status: MusicEventStatus.OPEN,
    });
    prisma.trackSuggestion.findFirst.mockResolvedValue({ id: 'track-1' });
    prisma.trackVote.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.voteForTrack('event-1', 'track-1', 'user-1'),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        error: expect.objectContaining({
          code: ErrorCode.RESOURCE_ALREADY_EXISTS,
        }),
      }),
    });
  });

  it('rejects a track that belongs to another event', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue({
      status: MusicEventStatus.OPEN,
    });
    prisma.trackSuggestion.findFirst.mockResolvedValue(null);

    await expect(
      service.voteForTrack('event-1', 'track-from-event-2', 'user-1'),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        error: expect.objectContaining({ code: ErrorCode.NOT_FOUND }),
      }),
    });
  });

  it('orders queued tracks by votes and then creation time', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue({
      status: MusicEventStatus.OPEN,
    });
    const older = new Date('2026-01-01T00:00:00.000Z');
    const newer = new Date('2026-01-02T00:00:00.000Z');
    prisma.trackSuggestion.findMany.mockResolvedValue([
      {
        id: 'most-voted',
        createdAt: newer,
        _count: { votes: 2 },
        votes: [{ id: 'my-vote' }],
      },
      {
        id: 'older',
        createdAt: older,
        _count: { votes: 1 },
        votes: [],
      },
      {
        id: 'newer',
        createdAt: newer,
        _count: { votes: 1 },
        votes: [],
      },
    ]);

    const result = await service.listQueuedTracks('event-1', 'user-1');

    expect(result.data.tracks.map((track) => track.id)).toEqual([
      'most-voted',
      'older',
      'newer',
    ]);
    expect(result.data.tracks.map((track) => track.hasVoted)).toEqual([
      true,
      false,
      false,
    ]);
    expect(prisma.trackSuggestion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          eventId: 'event-1',
          status: TrackSuggestionStatus.QUEUED,
        },
        take: 50,
        orderBy: [
          { votes: { _count: 'desc' } },
          { createdAt: 'asc' },
          { id: 'asc' },
        ],
      }),
    );
  });

  it('locks and rechecks the event inside the suggestion transaction', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue({
      status: MusicEventStatus.OPEN,
    });
    prisma.trackSuggestion.create.mockResolvedValue({ id: 'track-1' });

    await service.suggestTrack('event-1', 'user-1', { title: 'Track' });

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.trackSuggestion.create).toHaveBeenCalled();
  });

  it('uses the bounded default and maximum event list limits', async () => {
    prisma.musicEvent.findMany.mockResolvedValue([]);

    await service.listEvents('user-1');
    expect(prisma.musicEvent.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ take: 50 }),
    );

    await service.listEvents('user-1', 500);
    expect(prisma.musicEvent.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ take: 100 }),
    );
  });

  it('uses the bounded default and maximum track list limits', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue({
      status: MusicEventStatus.OPEN,
    });
    prisma.trackSuggestion.findMany.mockResolvedValue([]);

    await service.listQueuedTracks('event-1', 'user-1');
    expect(prisma.trackSuggestion.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ take: 50 }),
    );

    await service.listQueuedTracks('event-1', 'user-1', 500);
    expect(prisma.trackSuggestion.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ take: 100 }),
    );
  });

  it('removes only the authenticated user vote', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue({
      status: MusicEventStatus.OPEN,
    });
    prisma.trackSuggestion.findFirst.mockResolvedValue({ id: 'track-1' });
    prisma.trackVote.deleteMany.mockResolvedValue({ count: 1 });

    await expect(
      service.removeVote('event-1', 'track-1', 'user-1'),
    ).resolves.toEqual({ data: { deleted: true } });

    expect(prisma.trackVote.deleteMany).toHaveBeenCalledWith({
      where: {
        trackId: 'track-1',
        userId: 'user-1',
      },
    });
    expect(prisma.$queryRaw).toHaveBeenCalledOnce();
  });

  it('allows invitations only for the owner and maps duplicate invitations', async () => {
    prisma.musicEvent.findFirst
      .mockResolvedValueOnce({ ownerId: 'owner-1' })
      .mockResolvedValueOnce(null);
    prisma.user.findUnique.mockResolvedValue({ id: 'invitee-1' });
    prisma.eventInvitation.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.inviteUser('event-1', 'owner-1', { inviteeId: 'invitee-1' }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        error: expect.objectContaining({
          code: ErrorCode.RESOURCE_ALREADY_EXISTS,
        }),
      }),
    });

    await expect(
      service.inviteUser('event-1', 'other-user', { inviteeId: 'invitee-1' }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        error: expect.objectContaining({ code: ErrorCode.NOT_FOUND }),
      }),
    });
  });

  it('rejects whitespace-only titles', async () => {
    await expect(
      service.createEvent('owner-1', { title: '   ' }),
    ).rejects.toBeInstanceOf(AppException);
    expect(prisma.musicEvent.create).not.toHaveBeenCalled();
  });

  const geo = {
    id: 'event-1',
    ownerId: 'owner',
    status: MusicEventStatus.OPEN,
    votingLicense: VotingLicense.GEO_TEMPORAL,
    latitude: 33.57,
    longitude: -7.59,
    radiusKm: 1,
    votingStartsAt: new Date('2026-01-01T16:00:00Z'),
    votingEndsAt: new Date('2026-01-01T18:00:00Z'),
    playbackVersion: 0,
  };

  it.each([
    'votingStartsAt',
    'votingEndsAt',
    'latitude',
    'longitude',
    'radiusKm',
  ] as const)('requires %s for a geo license', async (key) => {
    const dto: CreateMusicEventDto = {
      title: 'Room',
      votingLicense: geo.votingLicense,
      latitude: geo.latitude,
      longitude: geo.longitude,
      radiusKm: geo.radiusKm,
      votingStartsAt: geo.votingStartsAt.toISOString(),
      votingEndsAt: geo.votingEndsAt.toISOString(),
    };
    delete dto[key];
    await expect(service.createEvent('owner', dto)).rejects.toBeInstanceOf(
      AppException,
    );
    expect(prisma.musicEvent.create).not.toHaveBeenCalled();
  });

  it('validates a partial update against existing settings', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue(geo);
    prisma.musicEvent.update.mockResolvedValue({ ...geo, radiusKm: 2 });
    await service.updateEvent('event-1', 'owner', { radiusKm: 2 });
    expect(prisma.musicEvent.update).toHaveBeenCalled();
    await expect(
      service.updateEvent('event-1', 'owner', {
        votingEndsAt: '2026-01-01T15:00:00Z',
      }),
    ).rejects.toBeInstanceOf(AppException);
    expect(prisma.musicEvent.update).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['2026-01-01T15:59:59Z', false],
    ['2026-01-01T16:00:00Z', true],
    ['2026-01-01T17:59:59Z', true],
    ['2026-01-01T18:00:00Z', false],
  ])('enforces voting window boundary %s', async (now, allowed) => {
    const clock = vi
      .spyOn(Date, 'now')
      .mockReturnValue(new Date(now).getTime());
    prisma.musicEvent.findFirst.mockResolvedValue(geo);
    prisma.trackSuggestion.findFirst.mockResolvedValue({ id: 'track-1' });
    prisma.trackVote.create.mockResolvedValue({ id: 'vote-1' });
    try {
      const request = service.voteForTrack('event-1', 'track-1', 'user', {
        latitude: geo.latitude,
        longitude: geo.longitude,
      });
      if (allowed)
        await expect(request).resolves.toMatchObject({
          data: { vote: { id: 'vote-1' } },
        });
      else await expect(request).rejects.toBeInstanceOf(AppException);
    } finally {
      clock.mockRestore();
    }
  });

  it.each([
    {},
    { latitude: 0, longitude: 0 },
    { latitude: NaN, longitude: 0 },
    { latitude: '33.57', longitude: -7.59 },
  ])('rejects missing, remote or invalid locations %j', async (location) => {
    const clock = vi
      .spyOn(Date, 'now')
      .mockReturnValue(new Date('2026-01-01T17:00:00Z').getTime());
    prisma.musicEvent.findFirst.mockResolvedValue(geo);
    try {
      await expect(
        service.voteForTrack('event-1', 'track-1', 'user', location as never),
      ).rejects.toBeInstanceOf(AppException);
    } finally {
      clock.mockRestore();
    }
    expect(prisma.trackVote.create).not.toHaveBeenCalled();
  });

  it('allows an owner to vote under invited-only without self-invitation', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue({
      ...geo,
      votingLicense: VotingLicense.INVITED_ONLY,
    });
    prisma.trackSuggestion.findFirst.mockResolvedValue({ id: 'track-1' });
    await service.voteForTrack('event-1', 'track-1', 'owner');
    expect(prisma.eventInvitation.findUnique).not.toHaveBeenCalled();
    expect(prisma.trackVote.create).toHaveBeenCalled();
  });

  it('rejects an uninvited voter even when the event is public', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue({
      ...geo,
      votingLicense: VotingLicense.INVITED_ONLY,
    });
    prisma.eventInvitation.findUnique.mockResolvedValue(null);
    await expect(
      service.voteForTrack('event-1', 'track-1', 'outsider'),
    ).rejects.toBeInstanceOf(AppException);
    expect(prisma.trackVote.create).not.toHaveBeenCalled();
  });

  it('rejects withdrawals from closed rooms or non-queued tracks', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue({
      ...geo,
      status: MusicEventStatus.CLOSED,
    });
    await expect(
      service.removeVote('event-1', 'track-1', 'user'),
    ).rejects.toBeInstanceOf(AppException);
    prisma.musicEvent.findFirst.mockResolvedValue(geo);
    prisma.trackSuggestion.findFirst.mockResolvedValue(null);
    await expect(
      service.removeVote('event-1', 'track-1', 'user'),
    ).rejects.toBeInstanceOf(AppException);
    expect(prisma.trackVote.deleteMany).not.toHaveBeenCalled();
  });

  it('rejects a stale playback advance before modifying tracks', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue({
      ...geo,
      playbackVersion: 3,
    });
    await expect(
      service.advancePlayback('event-1', 'owner', 2),
    ).rejects.toBeInstanceOf(AppException);
    expect(prisma.trackSuggestion.updateMany).not.toHaveBeenCalled();
  });

  it('advances the queue and returns the new version atomically', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue(geo);
    prisma.trackSuggestion.findFirst.mockResolvedValue({ id: 'next' });
    prisma.trackSuggestion.update.mockResolvedValue({
      id: 'next',
      status: TrackSuggestionStatus.PLAYING,
    });
    prisma.musicEvent.update.mockResolvedValue({ playbackVersion: 1 });
    await expect(
      service.advancePlayback('event-1', 'owner', 0),
    ).resolves.toEqual({
      data: {
        currentTrack: { id: 'next', status: 'PLAYING' },
        playbackVersion: 1,
      },
    });
    expect(prisma.trackSuggestion.updateMany).toHaveBeenCalledWith({
      where: { eventId: 'event-1', status: 'PLAYING' },
      data: { status: 'PLAYED' },
    });
  });

  it('returns null when the queue is empty and invalidates the advance version', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue(geo);
    prisma.trackSuggestion.findFirst.mockResolvedValue(null);
    prisma.musicEvent.update.mockResolvedValue({ playbackVersion: 1 });
    await expect(
      service.advancePlayback('event-1', 'owner', 0),
    ).resolves.toEqual({ data: { currentTrack: null, playbackVersion: 1 } });
  });

  it('closing a room finishes playback and invalidates old callbacks', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue(geo);
    await service.updateEvent('event-1', 'owner', {
      status: MusicEventStatus.CLOSED,
    });
    expect(prisma.trackSuggestion.updateMany).toHaveBeenCalled();
    expect(prisma.musicEvent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ playbackVersion: { increment: 1 } }),
      }),
    );
  });

  it('rechecks private access for every polling snapshot', async () => {
    prisma.musicEvent.findFirst.mockResolvedValue(null);
    await expect(
      service.getState('event-1', 'revoked-user'),
    ).rejects.toBeInstanceOf(AppException);
    expect(prisma.trackSuggestion.findMany).not.toHaveBeenCalled();
  });
});
