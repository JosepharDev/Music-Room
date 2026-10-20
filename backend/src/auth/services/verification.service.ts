import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';

import { PrismaService } from '../../prisma/prisma.service.js';
import { MailService } from '../../mail/mail.service.js';
import { AppException } from '../../common/errors/app.exception.js';
import { ErrorCode } from '../../common/errors/error-code.js';

import {
  BCRYPT_ROUNDS,
  MAX_OTP_ATTEMPTS,
  normalizeEmail,
  OTP_EXPIRY_MS,
} from '../auth.constants.js';

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  generateOtpPayload(userId: string) {
    const code = randomInt(100000, 1000000).toString();
    const tokenHash = this.hashOtpCode(userId, code);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
    return { code, tokenHash, expiresAt };
  }

  async sendInitialVerificationEmail(email: string, code: string) {
    try {
      await this.mailService.sendVerificationEmail(email, code);
    } catch {
      this.logger.warn(
        'Verification email delivery failed. Account remains unverified.',
      );
    }
  }


async verifyEmail(rawEmail: string, code: string) {
  const email = normalizeEmail(rawEmail);

  const user = await this.prisma.user.findUnique({
    where: { email },
    select: { id: true, emailVerified: true },
  });

  if (!user) {
    throw new AppException(
      ErrorCode.INVALID_VERIFICATION_CODE,
      'Invalid or expired verification code.',
      HttpStatus.BAD_REQUEST,
    );
  }

  if (user.emailVerified) {
    return {
      data: {
        message: 'Email is already verified.',
      },
    };
  }

  const tokenRecord =
    await this.prisma.emailVerificationToken.findUnique({
      where: { userId: user.id },
    });

  if (
    !tokenRecord ||
    tokenRecord.expiresAt <= new Date() ||
    tokenRecord.attempts >= MAX_OTP_ATTEMPTS
  ) {
    throw new AppException(
      ErrorCode.INVALID_VERIFICATION_CODE,
      'Invalid or expired verification code.',
      HttpStatus.BAD_REQUEST,
    );
  }

  const expectedHash = this.hashOtpCode(
    user.id,
    code.trim(),
  );

  const isValid = this.safeCompareHex(
    expectedHash,
    tokenRecord.tokenHash,
  );

  if (!isValid) {
    const now = new Date();

    const updated =
      await this.prisma.emailVerificationToken.updateMany({
        where: {
          id: tokenRecord.id,
          tokenHash: tokenRecord.tokenHash,
          expiresAt: { gt: now },
          attempts: { lt: MAX_OTP_ATTEMPTS - 1 },
        },
        data: {
          attempts: { increment: 1 },
        },
      });

    if (updated.count === 0) {
      await this.prisma.emailVerificationToken.deleteMany({
        where: {
          id: tokenRecord.id,
          tokenHash: tokenRecord.tokenHash,
          attempts: { gte: MAX_OTP_ATTEMPTS - 1 },
        },
      });
    }

    throw new AppException(
      ErrorCode.INVALID_VERIFICATION_CODE,
      'Invalid or expired verification code.',
      HttpStatus.BAD_REQUEST,
    );
  }

  await this.prisma.$transaction(async (tx) => {
    const now = new Date();

    const consumed =
      await tx.emailVerificationToken.deleteMany({
        where: {
          id: tokenRecord.id,
          tokenHash: tokenRecord.tokenHash,
          expiresAt: { gt: now },
          attempts: { lt: MAX_OTP_ATTEMPTS },
        },
      });

    if (consumed.count !== 1) {
      throw new AppException(
        ErrorCode.INVALID_VERIFICATION_CODE,
        'Invalid or expired verification code.',
        HttpStatus.BAD_REQUEST,
      );
    }

    await tx.user.update({
      where: { id: user.id },
      data: { emailVerified: true },
    });
  });

  return {
    data: {
      message: 'Email verified successfully.',
    },
  };
}

  async resendVerificationEmail(rawEmail: string) {
    const email = normalizeEmail(rawEmail);
    const responseMessage =
      'If an unverified account exists with this email, a verification code has been sent.';

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, emailVerified: true },
    });

    if (!user || !user.email || user.emailVerified) {
      return { data: { message: responseMessage } };
    }

    const { code, tokenHash, expiresAt } = this.generateOtpPayload(user.id);

    await this.prisma.emailVerificationToken.upsert({
      where: { userId: user.id },
      update: { tokenHash, attempts: 0, expiresAt },
      create: { userId: user.id, tokenHash, expiresAt },
    });

    try {
      await this.mailService.sendVerificationEmail(email, code);
    } catch (error) {
      this.logger.error(
        'Failed to resend verification email.',
        error instanceof Error ? error.stack : String(error),
      );
    }

    return { data: { message: responseMessage } };
  }

  async addEmailToCurrentUser(userId: string, rawEmail: string) {
    const email = normalizeEmail(rawEmail);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, emailVerified: true },
    });

    if (!user) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'User not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    if (user.emailVerified) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Your email is already verified.',
        HttpStatus.CONFLICT,
      );
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser && existingUser.id !== userId) {
      throw new AppException(
        ErrorCode.EMAIL_ALREADY_EXISTS,
        'An account with this email already exists.',
        HttpStatus.CONFLICT,
      );
    }

    if (user.email !== email) {
      await this.prisma.$transaction([
        this.prisma.emailVerificationToken.deleteMany({ where: { userId } }),
        this.prisma.user.update({
          where: { id: userId },
          data: { email, emailVerified: false },
        }),
      ]);
    }

    return this.resendVerificationEmail(email);
  }


  async forgotPassword(rawEmail: string) {
  const email = normalizeEmail(rawEmail);

  const responseMessage =
    'If an account exists with this email, a password reset code has been sent.';

  const user = await this.prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true },
  });

  if (!user || !user.email) {
    return { data: { message: responseMessage } };
  }

  const { code, tokenHash, expiresAt } =
    this.generateOtpPayload(user.id);

  await this.prisma.passwordResetToken.upsert({
    where: { userId: user.id },
    update: {
      tokenHash,
      attempts: 0,
      expiresAt,
    },
    create: {
      userId: user.id,
      tokenHash,
      attempts: 0,
      expiresAt,
    },
  });

  try {
    await this.mailService.sendPasswordResetEmail(
      user.email,
      code,
    );
  } catch (error: unknown) {
    const smtpError = error as {
      name?: string;
      code?: string;
      command?: string;
      responseCode?: number;
      message?: string;
    };

    this.logger.warn(
      [
        'Password reset email delivery failed.',
        `name=${smtpError?.name ?? 'unknown'}`,
        `code=${smtpError?.code ?? 'unknown'}`,
        `command=${smtpError?.command ?? 'unknown'}`,
        `responseCode=${smtpError?.responseCode ?? 'unknown'}`,
        `message=${(smtpError?.message ?? 'unknown').replace(/\s+/g, ' ').slice(0, 250)}`,
      ].join(' '),
    );
  }

  return {
    data: {
      message: responseMessage,
    },
  };
}



  async resetPassword(rawEmail: string, code: string, newPassword: string) {
    const email = normalizeEmail(rawEmail);
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    const invalidCode = () =>
      new AppException(
        ErrorCode.INVALID_RESET_OTP,
        'Invalid or expired password reset code.',
        HttpStatus.UNAUTHORIZED,
      );

    if (!user) {
      throw invalidCode();
    }

    const tokenRecord = await this.prisma.passwordResetToken.findUnique({
      where: { userId: user.id },
      select: {
        id: true,
        userId: true,
        tokenHash: true,
        attempts: true,
        expiresAt: true,
      },
    });

    const now = new Date();
    if (!tokenRecord) {
      throw invalidCode();
    }

    if (
      tokenRecord.expiresAt <= now ||
      tokenRecord.attempts >= MAX_OTP_ATTEMPTS
    ) {
      await this.prisma.passwordResetToken.deleteMany({
        where: {
          id: tokenRecord.id,
          OR: [
            { expiresAt: { lte: now } },
            { attempts: { gte: MAX_OTP_ATTEMPTS } },
          ],
        },
      });
      throw invalidCode();
    }

    const tokenHash = this.hashOtpCode(user.id, code.trim());
    if (!this.safeCompareHex(tokenHash, tokenRecord.tokenHash)) {
      const updated = await this.prisma.passwordResetToken.updateMany({
        where: {
          id: tokenRecord.id,
          tokenHash: tokenRecord.tokenHash,
          expiresAt: { gt: now },
          attempts: { lt: MAX_OTP_ATTEMPTS - 1 },
        },
        data: { attempts: { increment: 1 } },
      });

      if (updated.count === 0) {
        await this.prisma.passwordResetToken.deleteMany({
          where: {
            id: tokenRecord.id,
            tokenHash: tokenRecord.tokenHash,
            attempts: { gte: MAX_OTP_ATTEMPTS - 1 },
          },
        });
      }

      throw invalidCode();
    }

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const consumed = await tx.passwordResetToken.deleteMany({
        where: {
          id: tokenRecord.id,
          tokenHash: tokenRecord.tokenHash,
          expiresAt: { gt: now },
          attempts: { lt: MAX_OTP_ATTEMPTS },
        },
      });

      if (consumed.count !== 1) {
        throw invalidCode();
      }

      await tx.user.update({
        where: { id: tokenRecord.userId },
        data: { passwordHash, emailVerified: true },
      });

      await tx.session.updateMany({
        where: { userId: tokenRecord.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    return { data: { message: 'Password has been reset successfully.' } };
  }

  private hashOtpCode(userId: string, code: string): string {
    const secret = process.env.OTP_HASH_SECRET;

    if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
      throw new Error(
        'OTP_HASH_SECRET must be configured with at least 32 bytes.',
      );
    }

    return createHmac('sha256', secret)
      .update(`${userId}:${code}`)
      .digest('hex');
  }

  private safeCompareHex(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  }
}