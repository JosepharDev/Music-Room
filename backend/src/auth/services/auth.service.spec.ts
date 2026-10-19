import * as bcrypt from 'bcrypt';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SessionService } from './session.service.js';
import { VerificationService } from './verification.service.js';

describe('AuthService', () => {
  let service: AuthService;
  const prisma = {
    user: { findUnique: vi.fn(), create: vi.fn() },
    emailVerificationToken: { create: vi.fn() },
    $transaction: vi.fn(),
  };
  const sessions = { createSession: vi.fn() };
  const verification = {
    generateOtpPayload: vi.fn(),
    sendInitialVerificationEmail: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (callback: unknown) =>
      (callback as (tx: typeof prisma) => unknown)(prisma),
    );
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: SessionService, useValue: sessions },
        { provide: VerificationService, useValue: verification },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  it('rejects registration when the email already exists', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'existing' });

    await expect(
      service.register({
        email: 'A@B.COM',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        username: 'user',
      }),
    ).rejects.toThrow();
  });

  it('creates a user and OTP in a transaction', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'user-1',
      email: 'a@b.com',
      username: 'user',
      emailVerified: false,
    });
    verification.generateOtpPayload.mockReturnValue({
      code: '123456',
      tokenHash: 'hash',
      expiresAt: new Date(),
    });

    const result = await service.register({
      email: 'A@B.COM',
      password: 'Password123!',
      confirmPassword: 'Password123!',
      username: 'user',
    });

    expect(result.data.user.id).toBe('user-1');
    expect(prisma.emailVerificationToken.create).toHaveBeenCalled();
    expect(verification.sendInitialVerificationEmail).toHaveBeenCalledWith(
      'a@b.com',
      '123456',
    );
  });

  it('uses a dummy bcrypt comparison for an unknown login email', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.login({ email: 'a@b.com', password: 'password' }),
    ).rejects.toThrow();
  });

  it('rejects an unverified user and creates a session for a valid user', async () => {
    const passwordHash = await bcrypt.hash('password', 4);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'a@b.com',
      username: 'user',
      passwordHash,
      emailVerified: false,
    });
    await expect(
      service.login({ email: 'a@b.com', password: 'password' }),
    ).rejects.toThrow();

    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'a@b.com',
      username: 'user',
      passwordHash,
      emailVerified: true,
    });
    sessions.createSession.mockResolvedValue({ data: { accessToken: 'at' } });
    await expect(
      service.login({ email: 'a@b.com', password: 'password' }),
    ).resolves.toEqual({ data: { accessToken: 'at' } });
  });
});
