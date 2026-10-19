import { HttpStatus, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

import { PrismaService } from '../../prisma/prisma.service.js';
import { AppException } from '../../common/errors/app.exception.js';
import { ErrorCode } from '../../common/errors/error-code.js';

import { RegisterDto } from '../dto/register.dto.js';
import { LoginDto } from '../dto/login.dto.js';
import { SessionService } from './session.service.js';
import { VerificationService } from './verification.service.js';
import {
  BCRYPT_ROUNDS,
  DUMMY_BCRYPT_HASH,
  normalizeEmail,
  USER_PUBLIC_SELECT,
} from '../auth.constants.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionService: SessionService,
    private readonly verificationService: VerificationService,
  ) {}

  async register(registerDto: RegisterDto) {
    const email = normalizeEmail(registerDto.email);

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new AppException(
        ErrorCode.EMAIL_ALREADY_EXISTS,
        'An account with this email already exists.',
        HttpStatus.CONFLICT,
      );
    }

    const passwordHash = await bcrypt.hash(registerDto.password, BCRYPT_ROUNDS);

    const { user, verificationCode } = await this.prisma.$transaction(
      async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            email,
            passwordHash,
            username: registerDto.username.trim(),
            profile: { create: {} },
          },
          select: USER_PUBLIC_SELECT,
        });

        const otp = this.verificationService.generateOtpPayload(createdUser.id);

        await tx.emailVerificationToken.create({
          data: {
            userId: createdUser.id,
            tokenHash: otp.tokenHash,
            expiresAt: otp.expiresAt,
          },
        });

        return { user: createdUser, verificationCode: otp.code };
      },
    );

    await this.verificationService.sendInitialVerificationEmail(
      email,
      verificationCode,
    );

    return { data: { user } };
  }

  async login(loginDto: LoginDto) {
    const email = normalizeEmail(loginDto.email);

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.passwordHash) {
      await bcrypt.compare(loginDto.password, DUMMY_BCRYPT_HASH);
      throw new AppException(
        ErrorCode.INVALID_CREDENTIALS,
        'Invalid email or password.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const passwordValid = await bcrypt.compare(
      loginDto.password,
      user.passwordHash,
    );

    if (!passwordValid) {
      throw new AppException(
        ErrorCode.INVALID_CREDENTIALS,
        'Invalid email or password.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (!user.emailVerified) {
      throw new AppException(
        ErrorCode.EMAIL_NOT_VERIFIED,
        'Please verify your email before logging in.',
        HttpStatus.FORBIDDEN,
      );
    }

    return this.sessionService.createSession({
      id: user.id,
      email: user.email,
      username: user.username,
      emailVerified: user.emailVerified,
    });
  }

  async getCurrentUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_PUBLIC_SELECT,
    });

    if (!user) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'User not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    return { data: { user } };
  }
}