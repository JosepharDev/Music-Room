import {
  type CallHandler,
  type ExecutionContext,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AppException } from '../errors/app.exception.js';
import { ErrorCode } from '../errors/error-code.js';
import { MobileActionLoggingInterceptor } from './mobile-action-logging.interceptor.js';

function createHttpContext(options: {
  method?: string;
  url?: string;
  headers?: Record<string, string>;
  userId?: string;
  statusCode?: number;
}): ExecutionContext {
  const req = {
    method: options.method ?? 'POST',
    originalUrl: options.url ?? '/api/v1/playlists',
    url: options.url ?? '/api/v1/playlists',
    headers: options.headers ?? {},
    user: options.userId ? { id: options.userId } : undefined,
  };
  const res = {
    statusCode: options.statusCode ?? HttpStatus.CREATED,
  };

  return {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ExecutionContext;
}

describe('MobileActionLoggingInterceptor', () => {
  it('does not log sensitive query parameters', () => {
    const logSpy = vi.fn();
    const interceptor = new MobileActionLoggingInterceptor({ log: logSpy } as unknown as Logger, true);
    const context = createHttpContext({ method: 'GET', url: '/api/v1/auth/google/callback?code=secret&state=value' });
    interceptor.intercept(context, { handle: () => of({}) }).subscribe();
    expect(JSON.parse(logSpy.mock.calls[0][0] as string).path).toBe('/api/v1/auth/google/callback');
    expect(logSpy.mock.calls[0][0]).not.toContain('secret');
  });

  it('logs explicit X-Platform, X-Device, and X-App-Version headers on success', () => {
    const logSpy = vi.fn();
    const logger = { log: logSpy } as unknown as Logger;
    const interceptor = new MobileActionLoggingInterceptor(logger, true);

    const ctx = createHttpContext({
      method: 'POST',
      url: '/api/v1/playlists/123/tracks',
      userId: 'user-42',
      statusCode: 201,
      headers: {
        'x-platform': 'iOS',
        'x-device': 'iPhone 15 Pro',
        'x-app-version': '1.2.0',
      },
    });
    const next: CallHandler = { handle: () => of({ data: { ok: true } }) };

    interceptor.intercept(ctx, next).subscribe();

    expect(logSpy).toHaveBeenCalledTimes(1);
    const logged = JSON.parse(logSpy.mock.calls[0][0] as string) as Record<
      string,
      unknown
    >;
    expect(logged).toEqual(
      expect.objectContaining({
        event: 'mobile_action',
        method: 'POST',
        path: '/api/v1/playlists/123/tracks',
        statusCode: 201,
        userId: 'user-42',
        platform: 'iOS',
        device: 'iPhone 15 Pro',
        appVersion: '1.2.0',
        durationMs: expect.any(Number),
      }),
    );
  });

  it('falls back to User-Agent parsing and logs HTTP error status codes', () => {
    const logSpy = vi.fn();
    const logger = { log: logSpy } as unknown as Logger;
    const interceptor = new MobileActionLoggingInterceptor(logger, true);

    const ctx = createHttpContext({
      method: 'PATCH',
      url: '/api/v1/profiles',
      headers: {
        'user-agent':
          'MusicRoom/2.0.1 (Linux; Android 14; SM-S918B Build/UP1A) okhttp/4.12.0',
      },
    });
    const next: CallHandler = {
      handle: () =>
        throwError(
          () =>
            new AppException(
              ErrorCode.VALIDATION_ERROR,
              'Invalid body',
              HttpStatus.BAD_REQUEST,
            ),
        ),
    };

    interceptor.intercept(ctx, next).subscribe({ error: () => undefined });

    expect(logSpy).toHaveBeenCalledTimes(1);
    const logged = JSON.parse(logSpy.mock.calls[0][0] as string) as Record<
      string,
      unknown
    >;
    expect(logged).toEqual(
      expect.objectContaining({
        event: 'mobile_action',
        method: 'PATCH',
        path: '/api/v1/profiles',
        statusCode: 400,
        userId: 'anonymous',
        platform: 'Android',
        device: 'SM-S918B',
        appVersion: '2.0.1',
      }),
    );
  });
});
