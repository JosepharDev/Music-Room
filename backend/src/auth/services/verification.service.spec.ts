import { createHmac } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { MailService } from '../../mail/mail.service.js';
import { TokenService } from './token.service.js';
import { VerificationService } from './verification.service.js';
import { MAX_OTP_ATTEMPTS } from '../auth.constants.js';

describe('VerificationService', () => {
  let service: VerificationService;
  const prisma = {
    user: { findUnique: vi.fn(), update: vi.fn() },
    emailVerificationToken: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
      upsert: vi.fn(),
    },
    passwordResetToken: { findUnique: vi.fn(), deleteMany: vi.fn() },
    session: { updateMany: vi.fn() },
    $transaction: vi.fn(),
  };
  const tokens = {
    hashRefreshToken: vi.fn(),
    generateRefreshToken: vi.fn(),
  };
  const mail = {
    sendVerificationEmail: vi.fn(),
    sendPasswordResetEmail: vi.fn(),
  };
  const now = new Date('2026-06-01T12:00:00Z');

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(now);
    prisma.$transaction.mockImplementation(async (callback: unknown) => {
      if (typeof callback === 'function') {
        return callback(prisma);
      }
      return Promise.all(callback as Promise<unknown>[]);
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VerificationService,
        { provide: PrismaService, useValue: prisma },
        { provide: TokenService, useValue: tokens },
        { provide: MailService, useValue: mail },
      ],
    }).compile();
    service = module.get(VerificationService);
  });

  afterEach(() => vi.useRealTimers());

  it('increments attempts atomically for an invalid OTP', async () => {
    const record = {
      id: 'otp-1',
      tokenHash: 'not-the-hash',
      attempts: 0,
      expiresAt: new Date(now.getTime() + 60_000),
    };
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      emailVerified: false,
    });
    prisma.emailVerificationToken.findUnique.mockResolvedValue(record);
    prisma.emailVerificationToken.updateMany.mockResolvedValue({ count: 1 });

    await expect(service.verifyEmail('A@B.COM', '000000')).rejects.toThrow();
    expect(prisma.emailVerificationToken.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'otp-1',
        tokenHash: 'not-the-hash',
        expiresAt: { gt: now },
        attempts: { lt: MAX_OTP_ATTEMPTS - 1 },
      },
      data: { attempts: { increment: 1 } },
    });
  });

  it('deletes an OTP when the attempt update loses the final-attempt race', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      emailVerified: false,
    });
    prisma.emailVerificationToken.findUnique.mockResolvedValue({
      id: 'otp-1',
      tokenHash: 'not-the-hash',
      attempts: MAX_OTP_ATTEMPTS - 1,
      expiresAt: new Date(now.getTime() + 60_000),
    });
    prisma.emailVerificationToken.updateMany.mockResolvedValue({ count: 0 });
    prisma.emailVerificationToken.deleteMany.mockResolvedValue({ count: 1 });

    await expect(service.verifyEmail('a@b.com', '000000')).rejects.toThrow();
    expect(prisma.emailVerificationToken.deleteMany).toHaveBeenCalled();
  });

  it('consumes a valid OTP and verifies the user in one transaction', async () => {
    const code = '123456';
    const tokenHash = createHmac('sha256', process.env.OTP_HASH_SECRET!)
      .update(`user-1:${code}`)
      .digest('hex');
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      emailVerified: false,
    });
    prisma.emailVerificationToken.findUnique.mockResolvedValue({
      id: 'otp-1',
      tokenHash,
      attempts: 0,
      expiresAt: new Date(now.getTime() + 60_000),
    });
    prisma.emailVerificationToken.deleteMany.mockResolvedValue({ count: 1 });

    await expect(service.verifyEmail('a@b.com', ` ${code} `)).resolves.toEqual({
      data: { message: 'Email verified successfully.' },
    });
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { emailVerified: true },
    });
  });

  it('does not update the user when OTP consumption loses the race', async () => {
    const code = '123456';
    const tokenHash = createHmac('sha256', process.env.OTP_HASH_SECRET!)
      .update(`user-1:${code}`)
      .digest('hex');
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      emailVerified: false,
    });
    prisma.emailVerificationToken.findUnique.mockResolvedValue({
      id: 'otp-1',
      tokenHash,
      attempts: 0,
      expiresAt: new Date(now.getTime() + 60_000),
    });
    prisma.emailVerificationToken.deleteMany.mockResolvedValue({ count: 0 });

    await expect(service.verifyEmail('a@b.com', code)).rejects.toThrow();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  describe('resetPassword', () => {
    const resetToken = {
      id: 'reset-1',
      userId: 'user-1',
      expiresAt: new Date(now.getTime() + 60_000),
    };

    beforeEach(() => tokens.hashRefreshToken.mockReturnValue('token-hash'));

    it('consumes the reset token and revokes active sessions atomically', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue(resetToken);
      prisma.passwordResetToken.deleteMany.mockResolvedValue({ count: 1 });

      await expect(service.resetPassword('raw-token', 'new-password')).resolves
        .toMatchObject({
          data: { message: 'Password has been reset successfully.' },
        });
      expect(prisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
        where: {
          id: 'reset-1',
          tokenHash: 'token-hash',
          expiresAt: { gt: now },
        },
      });
      expect(prisma.user.update).toHaveBeenCalled();
      expect(prisma.session.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', revokedAt: null },
        data: { revokedAt: now },
      });
    });

    it('does not update user or sessions when reset consumption loses the race', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue(resetToken);
      prisma.passwordResetToken.deleteMany.mockResolvedValue({ count: 0 });

      await expect(
        service.resetPassword('raw-token', 'new-password'),
      ).rejects.toThrow();
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.session.updateMany).not.toHaveBeenCalled();
    });
  });
});
