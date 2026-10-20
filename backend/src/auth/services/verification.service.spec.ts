import { createHmac } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { MailService } from '../../mail/mail.service.js';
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
    passwordResetToken: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
      upsert: vi.fn(),
    },
    session: { updateMany: vi.fn() },
    $transaction: vi.fn(),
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

  describe('password reset OTP', () => {
    const resetRecord = {
      id: 'reset-1',
      userId: 'user-1',
      tokenHash: createHmac('sha256', process.env.OTP_HASH_SECRET!)
        .update('user-1:123456')
        .digest('hex'),
      attempts: 0,
      expiresAt: new Date(now.getTime() + 60_000),
    };

    it('generates and stores a hashed OTP without revealing it for unknown emails', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.forgotPassword('unknown@example.com')).resolves.toEqual({
        data: {
          message:
            'If an account exists with this email, a password reset code has been sent.',
        },
      });
      expect(mail.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('stores only the OTP hash and sends the plaintext code by email', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'user@example.com',
      });

      await service.forgotPassword('USER@EXAMPLE.COM');

      expect(prisma.passwordResetToken.upsert).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        update: expect.objectContaining({
          attempts: 0,
          expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
          tokenHash: expect.not.stringMatching(/123456/),
        }),
        create: expect.objectContaining({
          attempts: 0,
          tokenHash: expect.any(String),
        }),
      });
      expect(mail.sendPasswordResetEmail).toHaveBeenCalledWith(
        'user@example.com',
        expect.stringMatching(/^\d{6}$/),
      );
    });

    it('consumes the reset OTP and revokes active sessions atomically', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });
      prisma.passwordResetToken.findUnique.mockResolvedValue(resetRecord);
      prisma.passwordResetToken.deleteMany.mockResolvedValue({ count: 1 });

      await expect(
        service.resetPassword('user@example.com', '123456', 'new-password'),
      ).resolves
        .toMatchObject({
          data: { message: 'Password has been reset successfully.' },
        });
      expect(prisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
        where: {
          id: 'reset-1',
          tokenHash: resetRecord.tokenHash,
          expiresAt: { gt: now },
          attempts: { lt: 5 },
        },
      });
      expect(prisma.user.update).toHaveBeenCalled();
      expect(prisma.session.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', revokedAt: null },
        data: { revokedAt: now },
      });
    });

    it('increments attempts and rejects an invalid OTP', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });
      prisma.passwordResetToken.findUnique.mockResolvedValue(resetRecord);
      prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });

      await expect(
        service.resetPassword('user@example.com', '000000', 'new-password'),
      ).rejects.toMatchObject({ status: 401 });
      expect(prisma.passwordResetToken.updateMany).toHaveBeenCalled();
    });

    it('does not update user or sessions when reset consumption loses the race', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });
      prisma.passwordResetToken.findUnique.mockResolvedValue(resetRecord);
      prisma.passwordResetToken.deleteMany.mockResolvedValue({ count: 0 });

      await expect(
        service.resetPassword('user@example.com', '123456', 'new-password'),
      ).rejects.toThrow();
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.session.updateMany).not.toHaveBeenCalled();
    });

    it('rejects expired and exhausted OTP records', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        ...resetRecord,
        attempts: 5,
        expiresAt: new Date(now.getTime() - 1),
      });

      await expect(
        service.resetPassword('user@example.com', '123456', 'new-password'),
      ).rejects.toMatchObject({ status: 401 });
      expect(prisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
        where: {
          id: 'reset-1',
          OR: [
            { expiresAt: { lte: now } },
            { attempts: { gte: MAX_OTP_ATTEMPTS } },
          ],
        },
      });
    });
  });
});
