import { HttpStatus, Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service.js';
import { AppException } from '../../common/errors/app.exception.js';
import { ErrorCode } from '../../common/errors/error-code.js';

import { TokenService } from './token.service.js';
import { RefreshDto } from '../dto/refresh.dto.js';
import {
  ACCESS_TOKEN_EXPIRES_IN_SECONDS,
  type PublicUser,
  SESSION_EXPIRY_MS,
} from '../auth.constants.js';

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
  ) {}

  async createSession(user: PublicUser) {
    const accessToken = this.tokenService.generateAccessToken(user.id);
    const refreshToken = this.tokenService.generateRefreshToken();
    const refreshTokenHash = this.tokenService.hashRefreshToken(refreshToken);
    const expiresAt = new Date(Date.now() + SESSION_EXPIRY_MS);

    await this.prisma.session.create({
      data: {
        userId: user.id,
        refreshTokenHash,
        expiresAt,
        lastUsedAt: new Date(),
      },
    });

    return {
      data: {
        accessToken,
        refreshToken,
        expiresIn: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
        user,
      },
    };
  }

  async refresh(refreshDto: RefreshDto) {
  const refreshTokenHash = this.tokenService.hashRefreshToken(
    refreshDto.refreshToken,
  );

  const session = await this.prisma.session.findUnique({
    where: { refreshTokenHash },
  });

  if (!session) {
    throw new AppException(
      ErrorCode.INVALID_REFRESH_TOKEN,
      'Invalid refresh token.',
      HttpStatus.UNAUTHORIZED,
    );
  }

  if (session.revokedAt) {
    throw new AppException(
      ErrorCode.SESSION_REVOKED,
      'Session has been revoked.',
      HttpStatus.UNAUTHORIZED,
    );
  }

  if (session.expiresAt <= new Date()) {
    throw new AppException(
      ErrorCode.INVALID_REFRESH_TOKEN,
      'Refresh token has expired.',
      HttpStatus.UNAUTHORIZED,
    );
  }

  const newAccessToken = this.tokenService.generateAccessToken(
    session.userId,
  );

  const newRefreshToken = this.tokenService.generateRefreshToken();

  const newRefreshTokenHash =
    this.tokenService.hashRefreshToken(newRefreshToken);

  const now = new Date();

  const newExpiresAt = new Date(
    now.getTime() + SESSION_EXPIRY_MS,
  );

  const rotation = await this.prisma.session.updateMany({
    where: {
      id: session.id,
      refreshTokenHash,
      revokedAt: null,
      expiresAt: { gt: now },
    },
    data: {
      refreshTokenHash: newRefreshTokenHash,
      expiresAt: newExpiresAt,
      lastUsedAt: now,
    },
  });

  if (rotation.count !== 1) {
    throw new AppException(
      ErrorCode.INVALID_REFRESH_TOKEN,
      'Invalid or expired refresh token.',
      HttpStatus.UNAUTHORIZED,
    );
  }

  return {
    data: {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      expiresIn: ACCESS_TOKEN_EXPIRES_IN_SECONDS,
    },
  };
  }
  async logout(refreshToken: string) {
  const refreshTokenHash = this.tokenService.hashRefreshToken(refreshToken);

  const session = await this.prisma.session.findUnique({
    where: { refreshTokenHash },
    select: { id: true, revokedAt: true },
  });

  if (!session) {
    throw new AppException(
      ErrorCode.INVALID_REFRESH_TOKEN,
      'Invalid refresh token.',
      HttpStatus.UNAUTHORIZED,
    );
  }

  if (session.revokedAt) {
    return { data: { message: 'Session already revoked.' } };
  }

  const revoked = await this.prisma.session.updateMany({
    where: {
      id: session.id,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });

  if (revoked.count === 0) {
    return { data: { message: 'Session already revoked.' } };
  }

  return { data: { message: 'Logged out successfully.' } };
}
}