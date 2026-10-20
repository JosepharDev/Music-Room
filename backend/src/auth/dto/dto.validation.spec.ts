import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AddEmailDto } from './add-email.dto.js';
import { GoogleOAuthExchangeDto } from './google-oauth-exchange.dto.js';
import { LoginDto } from './login.dto.js';
import { RegisterDto } from './register.dto.js';
import { ResetPasswordDto } from './reset-password.dto.js';
import { VerifyEmailDto } from './verify-email.dto.js';

async function errors<T>(type: new () => T, input: object) {
  return validate(plainToInstance(type, input));
}

describe('auth DTO validation', () => {
  it('rejects invalid registration input and password mismatch', async () => {
    const result = await errors(RegisterDto, {
      email: 'not-an-email',
      password: 'short',
      confirmPassword: 'different',
      username: '',
    });
    expect(result.map((error) => error.property)).toEqual(
      expect.arrayContaining(['email', 'password', 'confirmPassword', 'username']),
    );
  });

  it('validates login credentials', async () => {
    expect((await errors(LoginDto, { email: 'bad', password: '' })).length).toBeGreaterThan(0);
  });

  it('requires a six-digit password reset OTP', async () => {
    expect(
      (await errors(ResetPasswordDto, {
        email: 'user@example.com',
        otp: 'token',
        password: 'long-enough-password',
      })).length,
    ).toBeGreaterThan(0);
  });

  it('does not accept the former token-only reset payload', async () => {
    expect(
      (await errors(ResetPasswordDto, {
        token: 'legacy-reset-token',
        password: 'long-enough-password',
      })).map((error) => error.property),
    ).toEqual(expect.arrayContaining(['email', 'otp']));
  });

  it('requires a six-character verification code', async () => {
    expect(
      (await errors(VerifyEmailDto, { email: 'user@example.com', code: '123' })).length,
    ).toBeGreaterThan(0);
  });

  it('requires a minimum reset password length', async () => {
    expect(
      (await errors(ResetPasswordDto, {
        email: 'user@example.com',
        otp: '123456',
        password: 'short',
      })).length,
    ).toBeGreaterThan(0);
  });

  it('validates PKCE exchange fields', async () => {
    expect(
      (
        await errors(GoogleOAuthExchangeDto, {
          code: 'invalid',
          codeVerifier: 'invalid',
        })
      ).length,
    ).toBeGreaterThan(0);
  });

  it('normalizes add-email input', async () => {
    const dto = plainToInstance(AddEmailDto, { email: ' User@Example.COM ' });
    expect(dto.email).toBe('user@example.com');
    expect((await validate(dto)).length).toBe(0);
  });
});
