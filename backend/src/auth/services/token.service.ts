import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import jwt from 'jsonwebtoken';

interface AccessTokenPayload {
  sub: string;
  iat?: number;
  exp?: number;
}

@Injectable()
export class TokenService {
  private readonly jwtSecret: string;

  constructor() {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret || Buffer.byteLength(jwtSecret, 'utf8') < 32) {
      throw new Error('JWT_SECRET must be configured with at least 32 bytes.');
    }
    this.jwtSecret = jwtSecret;
  }

  generateAccessToken(userId: string): string {
    return jwt.sign(
      {
        sub: userId,
      },
      this.jwtSecret,
      {
        expiresIn: '15m',
      },
    );
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    return jwt.verify(
      token,
      this.jwtSecret,
    ) as AccessTokenPayload;
  }

  generateRefreshToken(): string {
    return randomBytes(32).toString('hex');
  }

  hashRefreshToken(refreshToken: string): string {
    return createHash('sha256')
      .update(refreshToken)
      .digest('hex');
  }
}