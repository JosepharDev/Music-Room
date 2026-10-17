import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SessionService } from './session.service.js';
import { TokenService } from './token.service.js';

describe('SessionService', () => {
  let service: SessionService;
  const prisma = {
    session: { findUnique: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
  };
  const tokens = {
    generateAccessToken: vi.fn(),
    generateRefreshToken: vi.fn(),
    hashRefreshToken: vi.fn(),
  };
  const now = new Date('2026-06-01T12:00:00Z');
  const session = {
    id: 'session-1',
    userId: 'user-1',
    refreshTokenHash: 'old-hash',
    expiresAt: new Date(now.getTime() + 10_000),
    revokedAt: null,
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(now);
    tokens.hashRefreshToken
      .mockReturnValueOnce('old-hash')
      .mockReturnValueOnce('new-hash');
    tokens.generateAccessToken.mockReturnValue('access');
    tokens.generateRefreshToken.mockReturnValue('raw-new');

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionService,
        { provide: PrismaService, useValue: prisma },
        { provide: TokenService, useValue: tokens },
      ],
    }).compile();
    service = module.get(SessionService);
  });

  afterEach(() => vi.useRealTimers());

  it('rotates refresh tokens with an atomic compare-and-swap', async () => {
    prisma.session.findUnique.mockResolvedValue(session);
    prisma.session.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.refresh({ refreshToken: 'raw-old' });

    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'session-1',
        refreshTokenHash: 'old-hash',
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        refreshTokenHash: 'new-hash',
        expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
        lastUsedAt: now,
      },
    });
    expect(result.data).toMatchObject({
      accessToken: 'access',
      refreshToken: 'raw-new',
      expiresIn: 900,
    });
  });

  it('rejects a refresh when the rotation loses the race', async () => {
    prisma.session.findUnique.mockResolvedValue(session);
    prisma.session.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.refresh({ refreshToken: 'raw-old' })).rejects.toThrow();
  });

  it('rejects missing, revoked, and expired sessions', async () => {
    prisma.session.findUnique.mockResolvedValueOnce(null);
    await expect(service.refresh({ refreshToken: 'raw-old' })).rejects.toThrow();

    prisma.session.findUnique.mockResolvedValueOnce({
      ...session,
      revokedAt: now,
    });
    await expect(service.refresh({ refreshToken: 'raw-old' })).rejects.toThrow();

    prisma.session.findUnique.mockResolvedValueOnce({
      ...session,
      expiresAt: new Date(now.getTime() - 1),
    });
    await expect(service.refresh({ refreshToken: 'raw-old' })).rejects.toThrow();
  });

  it('revokes logout atomically and handles a lost race', async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: 'session-1',
      revokedAt: null,
    });
    prisma.session.updateMany.mockResolvedValue({ count: 1 });

    await expect(service.logout('raw')).resolves.toMatchObject({
      data: { message: 'Logged out successfully.' },
    });
    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: { id: 'session-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });

    prisma.session.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.logout('raw')).resolves.toMatchObject({
      data: { message: 'Session already revoked.' },
    });
  });
});
