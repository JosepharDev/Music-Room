import {
  type CallHandler,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  type NestInterceptor,
  Optional,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { type Observable, tap } from 'rxjs';

export interface MobileClientMetadata {
  platform: string;
  device: string;
  appVersion: string;
}

export interface MobileActionLogEntry extends MobileClientMetadata {
  event: 'mobile_action';
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  userId: string;
}

/**
 * Logs every HTTP action with the caller's mobile client metadata as required
 * by Subject V.6 ("Securing"):
 * - Platform (Android, iOS, etc.)
 * - Device (iPhone, iPad, Samsung, Pixel, etc.)
 * - Application Version
 *
 * Clients can send explicit headers (`X-Platform`, `X-Device`, `X-App-Version`)
 * or rely on standard `User-Agent` parsing.
 */
@Injectable()
export class MobileActionLoggingInterceptor implements NestInterceptor {
  private readonly logger: Logger;

  constructor(
    @Optional() logger?: Logger,
    @Optional() private readonly forceLogInTest = false,
  ) {
    this.logger = logger ?? new Logger('MobileAction');
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const startedAt = Date.now();
    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: { id?: string } }>();
    const res = http.getResponse<Response>();

    return next.handle().pipe(
      tap({
        next: () => {
          this.writeLog(req, res.statusCode || HttpStatus.OK, startedAt);
        },
        error: (error: unknown) => {
          const status =
            error instanceof HttpException
              ? error.getStatus()
              : HttpStatus.INTERNAL_SERVER_ERROR;
          this.writeLog(req, status, startedAt);
        },
      }),
    );
  }

  extractMetadata(
    headers: Record<string, string | string[] | undefined>,
  ): MobileClientMetadata {
    const userAgent = this.header(headers, 'user-agent') ?? '';

    const platform =
      this.header(headers, 'x-platform') ??
      this.header(headers, 'x-client-platform') ??
      this.parsePlatform(userAgent);

    const device =
      this.header(headers, 'x-device') ??
      this.header(headers, 'x-device-model') ??
      this.header(headers, 'x-device-name') ??
      this.parseDevice(userAgent);

    const appVersion =
      this.header(headers, 'x-app-version') ??
      this.header(headers, 'x-application-version') ??
      this.header(headers, 'x-client-version') ??
      this.parseAppVersion(userAgent);

    return { platform, device, appVersion };
  }

  private writeLog(
    req: Request & { user?: { id?: string } },
    statusCode: number,
    startedAt: number,
  ) {
    if (process.env.NODE_ENV === 'test' && !this.forceLogInTest) {
      return;
    }

    const metadata = this.extractMetadata(req.headers);
    const entry: MobileActionLogEntry = {
      event: 'mobile_action',
      method: req.method,
      path: req.originalUrl || req.url,
      statusCode,
      durationMs: Math.max(0, Date.now() - startedAt),
      userId: req.user?.id ?? 'anonymous',
      ...metadata,
    };

    this.logger.log(JSON.stringify(entry));
  }

  private header(
    headers: Record<string, string | string[] | undefined>,
    name: string,
  ): string | null {
    const raw = headers[name] ?? headers[name.toLowerCase()];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value !== 'string') {
      return null;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed.slice(0, 120) : null;
  }

  private parsePlatform(userAgent: string): string {
    if (/android/i.test(userAgent)) return 'Android';
    if (/iphone|ipad|ipod|cfnetwork|darwin/i.test(userAgent)) return 'iOS';
    if (/windows/i.test(userAgent)) return 'Windows';
    if (/macintosh|mac os x/i.test(userAgent)) return 'macOS';
    if (/linux/i.test(userAgent)) return 'Linux';
    return 'unknown';
  }

  private parseDevice(userAgent: string): string {
    const match = /\(([^)]+)\)/.exec(userAgent);
    if (!match?.[1]) {
      return 'unknown';
    }
    const parts = match[1]
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean);
    const model =
      parts.find(
        (part) =>
          !/^(linux|u|android\b)/i.test(part) &&
          /iphone|ipad|ipod|pixel|sm-|samsung|xiaomi|redmi|oneplus|build\//i.test(
            part,
          ),
      ) ??
      parts.at(-1) ??
      'unknown';
    return model.replace(/\s+build\/.*$/i, '').slice(0, 120);
  }

  private parseAppVersion(userAgent: string): string {
    const match = /(?:musicroom|expo|okhttp)\/([0-9A-Za-z._-]+)/i.exec(
      userAgent,
    );
    return match?.[1] ? match[1].slice(0, 64) : 'unknown';
  }
}
