import { Test, TestingModule } from '@nestjs/testing';

import { PrismaService } from '../prisma/prisma.service.js';
import { FriendsService } from './friends.service.js';

const person = (id: string, username: string, usernameVisibility = 'PUBLIC') => ({
  id,
  username,
  profile: { usernameVisibility },
});

const relationship = (overrides: Record<string, unknown> = {}) => ({
  id: 'friendship-1',
  userOneId: 'a',
  userTwoId: 'b',
  requestedById: 'a',
  status: 'PENDING',
  createdAt: new Date('2026-10-24T10:00:00.000Z'),
  updatedAt: new Date('2026-10-24T10:00:00.000Z'),
  userOne: person('a', 'alice'),
  userTwo: person('b', 'bob'),
  ...overrides,
});

describe('FriendsService', () => {
  let service: FriendsService;
  const prisma = {
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    friendship: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(async (callback) => callback(prisma)),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FriendsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(FriendsService);
  });

  it('creates one canonical pending request and returns the other user', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'b' });
    prisma.friendship.findUnique.mockResolvedValue(null);
    prisma.friendship.create.mockResolvedValue(relationship());

    await expect(service.createRequest('a', 'b')).resolves.toEqual({
      data: {
        request: {
          id: 'friendship-1',
          user: { id: 'b', username: 'bob' },
          createdAt: new Date('2026-10-24T10:00:00.000Z'),
        },
      },
    });
    expect(prisma.friendship.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { userOneId: 'a', userTwoId: 'b', requestedById: 'a' },
      }),
    );
  });

  it('rejects self requests and duplicate or reverse pending requests', async () => {
    await expect(service.createRequest('a', 'a')).rejects.toMatchObject({
      status: 400,
    });

    prisma.user.findUnique.mockResolvedValue({ id: 'b' });
    prisma.friendship.findUnique.mockResolvedValue(relationship());
    await expect(service.createRequest('b', 'a')).rejects.toMatchObject({
      status: 409,
      response: { error: { code: 'RESOURCE_ALREADY_EXISTS' } },
    });
  });

  it('only lets the recipient accept a pending request', async () => {
    prisma.friendship.findUnique.mockResolvedValue(relationship());
    prisma.friendship.update.mockResolvedValue(
      relationship({ status: 'ACCEPTED' }),
    );

    await expect(service.acceptRequest('b', 'a')).resolves.toEqual({
      data: {
        friend: {
          id: 'a',
          username: 'alice',
          since: new Date('2026-10-24T10:00:00.000Z'),
        },
      },
    });

    await expect(service.acceptRequest('a', 'b')).rejects.toMatchObject({
      status: 403,
    });
  });

  it('lists accepted friends separately from incoming and outgoing requests', async () => {
    prisma.friendship.findMany
      .mockResolvedValueOnce([
        relationship({ status: 'ACCEPTED', userTwo: person('b', 'bob', 'FRIENDS') }),
      ])
      .mockResolvedValueOnce([relationship({ requestedById: 'b' })])
      .mockResolvedValueOnce([relationship()]);

    await expect(service.listFriends('a')).resolves.toEqual({
      data: {
        friends: [
          {
            id: 'b',
            username: 'bob',
            since: new Date('2026-10-24T10:00:00.000Z'),
          },
        ],
        incomingRequests: [
          {
            id: 'friendship-1',
            user: { id: 'b', username: 'bob' },
            createdAt: new Date('2026-10-24T10:00:00.000Z'),
          },
        ],
        outgoingRequests: [
          {
            id: 'friendship-1',
            user: { id: 'b', username: 'bob' },
            createdAt: new Date('2026-10-24T10:00:00.000Z'),
          },
        ],
      },
    });
  });

  it('keeps private usernames hidden even from accepted friends', async () => {
    prisma.friendship.findMany
      .mockResolvedValueOnce([
        relationship({
          status: 'ACCEPTED',
          userTwo: person('b', 'bob', 'PRIVATE'),
        }),
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const result = await service.listFriends('a');
    expect(result.data.friends[0]).toMatchObject({ id: 'b', username: null });
  });

  it('searches public users with a trimmed query and rejects whitespace-only queries', async () => {
    await expect(
      service.searchPeople('a', { query: '   ' }),
    ).rejects.toMatchObject({
      status: 400,
      response: { error: { code: 'VALIDATION_ERROR' } },
    });

    prisma.user.findMany.mockResolvedValue([{ id: 'b', username: 'bob' }]);
    await expect(
      service.searchPeople('a', { query: '  bo  ', limit: 5 }),
    ).resolves.toEqual({
      data: { users: [{ id: 'b', username: 'bob' }] },
    });
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: { not: 'a' },
          username: { contains: 'bo', mode: 'insensitive' },
          profile: { is: { usernameVisibility: 'PUBLIC' } },
        },
        take: 5,
      }),
    );
  });

  it('cancels pending requests and removes accepted friends', async () => {
    prisma.friendship.findUnique.mockResolvedValueOnce(relationship());
    prisma.friendship.delete.mockResolvedValueOnce(relationship());
    await expect(service.cancelOrDeclineRequest('a', 'b')).resolves.toEqual({
      data: { deleted: true },
    });

    prisma.friendship.findUnique.mockResolvedValueOnce(
      relationship({ status: 'ACCEPTED' }),
    );
    prisma.friendship.delete.mockResolvedValueOnce(
      relationship({ status: 'ACCEPTED' }),
    );
    await expect(service.removeFriend('a', 'b')).resolves.toEqual({
      data: { deleted: true },
    });
  });
});
