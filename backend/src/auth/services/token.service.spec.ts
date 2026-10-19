import jwt from 'jsonwebtoken';
import { Test, TestingModule } from '@nestjs/testing';
import { TokenService } from './token.service.js';

describe('TokenService', () => {
  let service: TokenService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [TokenService],
    }).compile();
    service = module.get(TokenService);
  });

  it('generates unique 64-character refresh tokens', () => {
    const first = service.generateRefreshToken();
    const second = service.generateRefreshToken();

    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(second).toMatch(/^[a-f0-9]{64}$/);
    expect(first).not.toBe(second);
  });

  it('hashes refresh tokens deterministically', () => {
    expect(service.hashRefreshToken('token')).toBe(
      service.hashRefreshToken('token'),
    );
    expect(service.hashRefreshToken('a')).not.toBe(
      service.hashRefreshToken('b'),
    );
    expect(service.hashRefreshToken('token')).toMatch(/^[a-f0-9]{64}$/);
  });

  it('generates and verifies access tokens with a subject', () => {
    const token = service.generateAccessToken('user-1');
    const payload = service.verifyAccessToken(token);

    expect(payload.sub).toBe('user-1');
    expect(payload.exp).toBeGreaterThan(payload.iat!);
  });

  it('rejects invalid and expired access tokens', () => {
    expect(() => service.verifyAccessToken('not-a-jwt')).toThrow();

    const expired = jwt.sign(
      { sub: 'user-1' },
      process.env.JWT_SECRET!,
      { expiresIn: -10 },
    );
    expect(() => service.verifyAccessToken(expired)).toThrow();
  });
});
