import { Test, TestingModule } from '@nestjs/testing';
import { HttpStatus } from '@nestjs/common';
import { createHash } from 'node:crypto';

import { OAuthService } from './oauth.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SessionService } from './session.service.js';
import { FacebookTokenService } from './facebook-token.service.js';
import { FortyTwoTokenService } from './fortytwo-token.service.js';
import { GoogleTokenService } from './google-token.service.js';
import { AppException } from '../../common/errors/app.exception.js';

describe('OAuthService', () => {
  let service: OAuthService;

  const prismaMock = {
    oAuthAccount: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    oAuthLoginCode: {
      create: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  const sessionServiceMock = {
    createSession: vi.fn(),
  };

  const facebookTokenServiceMock = {
    verifyAccessToken: vi.fn(),
  };

  const googleTokenServiceMock = {
    verifyIdToken: vi.fn(),
  };

  const fortyTwoTokenServiceMock = {
    buildAuthorizationUrl: vi.fn(),
    verifyAccessToken: vi.fn(),
    exchangeCodeForProfile: vi.fn(),
    resolveProfile: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OAuthService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
        {
          provide: SessionService,
          useValue: sessionServiceMock,
        },
        {
          provide: FacebookTokenService,
          useValue: facebookTokenServiceMock,
        },
        {
          provide: GoogleTokenService,
          useValue: googleTokenServiceMock,
        },
        {
          provide: FortyTwoTokenService,
          useValue: fortyTwoTokenServiceMock,
        },
      ],
    }).compile();

    service = module.get<OAuthService>(OAuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('linkGoogleAccount', () => {
    it('should link a Google account to the current user', async () => {
      googleTokenServiceMock.verifyIdToken.mockResolvedValue({
        providerAccountId: 'google-123',
        email: 'user@example.com',
        emailVerified: true,
        firstName: 'Test',
        lastName: 'User',
      });
      prismaMock.oAuthAccount.findUnique.mockResolvedValue(null);
      prismaMock.oAuthAccount.create.mockResolvedValue({ id: 'oauth-1' });

      const result = await service.linkGoogleAccount('user-1', 'id-token');

      expect(prismaMock.oAuthAccount.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          provider: 'GOOGLE',
          providerAccountId: 'google-123',
        },
      });
      expect(result).toEqual({
        data: {
          provider: 'google',
          linked: true,
        },
      });
    });

    it('should reject linking an account already linked to the same user', async () => {
      googleTokenServiceMock.verifyIdToken.mockResolvedValue({
        providerAccountId: 'google-123',
        email: 'user@example.com',
        emailVerified: true,
        firstName: 'Test',
        lastName: 'User',
      });
      prismaMock.oAuthAccount.findUnique.mockResolvedValue({
        userId: 'user-1',
      });

      await expect(
        service.linkGoogleAccount('user-1', 'id-token'),
      ).rejects.toThrow(AppException);

      try {
        await service.linkGoogleAccount('user-1', 'id-token');
      } catch (error) {
        expect(error).toBeInstanceOf(AppException);
        expect((error as AppException).getStatus()).toBe(HttpStatus.CONFLICT);
      }
    });

    it('should reject linking an account linked to another user', async () => {
      googleTokenServiceMock.verifyIdToken.mockResolvedValue({
        providerAccountId: 'google-123',
        email: 'user@example.com',
        emailVerified: true,
        firstName: 'Test',
        lastName: 'User',
      });
      prismaMock.oAuthAccount.findUnique.mockResolvedValue({
        userId: 'user-2',
      });

      await expect(
        service.linkGoogleAccount('user-1', 'id-token'),
      ).rejects.toThrow(AppException);
    });
  });

  describe('linkFacebookAccount', () => {
    it('should link a Facebook account to the current user', async () => {
      facebookTokenServiceMock.verifyAccessToken.mockResolvedValue({
        providerAccountId: 'fb-123',
        email: 'user@example.com',
        name: 'Test User',
      });
      prismaMock.oAuthAccount.findUnique.mockResolvedValue(null);
      prismaMock.oAuthAccount.create.mockResolvedValue({ id: 'oauth-1' });

      const result = await service.linkFacebookAccount('user-1', 'fb-token');

      expect(prismaMock.oAuthAccount.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          provider: 'FACEBOOK',
          providerAccountId: 'fb-123',
        },
      });
      expect(result).toEqual({
        data: {
          provider: 'facebook',
          linked: true,
        },
      });
    });
  });

  describe('42 Intra authentication and account linking', () => {
    it('logs in and creates a new 42 user when not yet registered', async () => {
      fortyTwoTokenServiceMock.resolveProfile.mockResolvedValue({
        providerAccountId: '42001',
        email: 'cadet@student.1337.ma',
        login: 'cadet',
        displayName: 'Cadet 1337',
      });
      prismaMock.oAuthAccount.findUnique.mockResolvedValue(null);
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.create.mockResolvedValue({
        id: 'user-42',
        email: 'cadet@student.1337.ma',
        username: 'cadet_123456789abc',
        emailVerified: true,
      });
      sessionServiceMock.createSession.mockResolvedValue({
        data: { accessToken: '42-jwt' },
      });

      const result = await service.loginWithFortyTwo({
        accessToken: '42-access-token',
      });

      expect(prismaMock.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'cadet@student.1337.ma',
            emailVerified: true,
            oauthAccounts: {
              create: {
                provider: 'FORTYTWO',
                providerAccountId: '42001',
              },
            },
          }),
        }),
      );
      expect(result).toEqual({ data: { accessToken: '42-jwt' } });
    });

    it('links a 42 account to an existing authenticated user', async () => {
      fortyTwoTokenServiceMock.resolveProfile.mockResolvedValue({
        providerAccountId: '42001',
        email: 'cadet@student.1337.ma',
        login: 'cadet',
        displayName: 'Cadet 1337',
      });
      prismaMock.oAuthAccount.findUnique.mockResolvedValue(null);
      prismaMock.oAuthAccount.create.mockResolvedValue({ id: 'oauth-42' });

      const result = await service.linkFortyTwoAccount('user-1', {
        accessToken: '42-access-token',
      });

      expect(prismaMock.oAuthAccount.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          provider: 'FORTYTWO',
          providerAccountId: '42001',
        },
      });
      expect(result).toEqual({
        data: {
          provider: 'fortytwo',
          linked: true,
        },
      });
    });
  });

  describe('loginWithGoogleIdToken', () => {
    it('should create a session for a new Google user', async () => {
      googleTokenServiceMock.verifyIdToken.mockResolvedValue({
        providerAccountId: 'google-123',
        email: 'new@example.com',
        emailVerified: true,
        firstName: 'New',
        lastName: 'User',
      });
      prismaMock.oAuthAccount.findUnique.mockResolvedValue(null);
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.create.mockResolvedValue({
        id: 'user-1',
        email: 'new@example.com',
        firstName: 'New',
        lastName: 'User',
        country: null,
        emailVerified: true,
      });
      sessionServiceMock.createSession.mockResolvedValue({
        data: { accessToken: 'at' },
      });

      const result = await service.loginWithGoogleIdToken('id-token');

      expect(sessionServiceMock.createSession).toHaveBeenCalled();
      expect(result).toEqual({ data: { accessToken: 'at' } });
    });

    it('returns the existing OAuth user without creating another account', async () => {
      googleTokenServiceMock.verifyIdToken.mockResolvedValue({
        providerAccountId: 'google-123',
        email: 'existing@example.com',
        emailVerified: true,
        username: 'Existing',
      });
      prismaMock.oAuthAccount.findUnique.mockResolvedValue({
        user: { id: 'user-1' },
      });
      sessionServiceMock.createSession.mockResolvedValue({
        data: { accessToken: 'at' },
      });

      await service.loginWithGoogleIdToken('id-token');

      expect(prismaMock.user.create).not.toHaveBeenCalled();
      expect(sessionServiceMock.createSession).toHaveBeenCalledWith({
        id: 'user-1',
      });
    });

    it('returns the winner when concurrent account creation races', async () => {
      const profile = {
        providerAccountId: 'google-123',
        email: 'new@example.com',
        emailVerified: true,
        username: 'New User',
      };
      googleTokenServiceMock.verifyIdToken.mockResolvedValue(profile);
      prismaMock.oAuthAccount.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ user: { id: 'winner' } });
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.create.mockRejectedValue({ code: 'P2002' });

      await expect(service.findOrCreateGoogleUser(profile)).resolves.toEqual({
        id: 'winner',
      });
    });
  });

  describe('exchangeGoogleLoginCode', () => {
    it('consumes a valid PKCE code atomically and creates a session', async () => {
      const code = 'oauth-code';
      const verifier = 'A'.repeat(43);
      const codeHash = createHash('sha256').update(code).digest('hex');
      const challenge = createHash('sha256')
        .update(verifier)
        .digest('base64url');
      const now = new Date('2026-06-01T12:00:00Z');
      vi.useFakeTimers();
      vi.setSystemTime(now);
      prismaMock.oAuthLoginCode.findUnique.mockResolvedValue({
        id: 'code-1',
        codeHash,
        codeChallenge: challenge,
        consumedAt: null,
        expiresAt: new Date(now.getTime() + 60_000),
        user: { id: 'user-1' },
      });
      prismaMock.oAuthLoginCode.updateMany.mockResolvedValue({ count: 1 });
      sessionServiceMock.createSession.mockResolvedValue({
        data: { accessToken: 'at' },
      });

      await expect(
        service.exchangeGoogleLoginCode(code, verifier),
      ).resolves.toEqual({ data: { accessToken: 'at' } });
      expect(prismaMock.oAuthLoginCode.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'code-1',
          codeHash,
          codeChallenge: challenge,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      vi.useRealTimers();
    });

    it('does not create a session when code consumption loses the race', async () => {
      const code = 'oauth-code';
      const verifier = 'A'.repeat(43);
      const codeHash = createHash('sha256').update(code).digest('hex');
      const challenge = createHash('sha256')
        .update(verifier)
        .digest('base64url');
      prismaMock.oAuthLoginCode.findUnique.mockResolvedValue({
        id: 'code-1',
        codeHash,
        codeChallenge: challenge,
        consumedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        user: { id: 'user-1' },
      });
      prismaMock.oAuthLoginCode.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.exchangeGoogleLoginCode(code, verifier),
      ).rejects.toThrow();
      expect(sessionServiceMock.createSession).not.toHaveBeenCalled();
    });
  });

  describe('Facebook account creation', () => {
    it('returns the winner when concurrent Facebook creation races', async () => {
      const profile = {
        providerAccountId: 'fb-1',
        email: 'new@example.com',
        name: 'New User',
      };
      prismaMock.oAuthAccount.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ user: { id: 'winner' } });
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.create.mockRejectedValue({ code: 'P2002' });

      await expect(service.findOrCreateFacebookUser(profile)).resolves.toEqual({
        id: 'winner',
      });
    });
  });
});
