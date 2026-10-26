import {
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception.js';
import { ErrorCode } from '../../common/errors/error-code.js';

export interface FortyTwoUserProfile {
  providerAccountId: string;
  email: string | null;
  login: string | null;
  displayName: string | null;
}

interface FortyTwoTokenResponse {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
}

interface FortyTwoMeResponse {
  id?: number | string;
  email?: string;
  login?: string;
  displayname?: string;
  usual_full_name?: string;
}

@Injectable()
export class FortyTwoTokenService {
  private get clientId() {
    return process.env.FORTYTWO_CLIENT_ID;
  }

  private get clientSecret() {
    return process.env.FORTYTWO_CLIENT_SECRET;
  }

  private get callbackUrl() {
    return process.env.FORTYTWO_CALLBACK_URL;
  }

  buildAuthorizationUrl(state: string): string {
    if (!this.clientId || !this.callbackUrl) {
      throw new InternalServerErrorException(
        '42 OAuth authentication is not configured.',
      );
    }

    const url = new URL('https://api.intra.42.fr/oauth/authorize');
    url.searchParams.set('client_id', this.clientId);
    url.searchParams.set('redirect_uri', this.callbackUrl);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'public');
    url.searchParams.set('state', state);
    return url.toString();
  }

  async exchangeCodeForProfile(
    code: string,
    redirectUri?: string,
  ): Promise<FortyTwoUserProfile> {
    const resolvedRedirectUri = redirectUri ?? this.callbackUrl;
    if (!this.clientId || !this.clientSecret || !resolvedRedirectUri) {
      throw new InternalServerErrorException(
        '42 OAuth authentication is not configured.',
      );
    }

    try {
      const tokenResponse = await fetch(
        'https://api.intra.42.fr/oauth/token',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            grant_type: 'authorization_code',
            client_id: this.clientId,
            client_secret: this.clientSecret,
            code,
            redirect_uri: resolvedRedirectUri,
          }),
        },
      );

      if (!tokenResponse.ok) {
        throw new UnauthorizedException('Invalid 42 authorization code.');
      }

      const tokenData = (await tokenResponse.json()) as FortyTwoTokenResponse;
      if (!tokenData.access_token) {
        throw new UnauthorizedException('Invalid 42 authorization code.');
      }

      return this.verifyAccessToken(tokenData.access_token);
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        error instanceof InternalServerErrorException
      ) {
        throw error;
      }
      throw new UnauthorizedException('42 authentication failed.');
    }
  }

  async verifyAccessToken(
    userAccessToken: string,
  ): Promise<FortyTwoUserProfile> {
    try {
      const meResponse = await fetch('https://api.intra.42.fr/v2/me', {
        headers: {
          Authorization: `Bearer ${userAccessToken}`,
          Accept: 'application/json',
        },
      });

      if (!meResponse.ok) {
        throw new UnauthorizedException('Invalid 42 access token.');
      }

      const profile = (await meResponse.json()) as FortyTwoMeResponse;
      if (profile.id === undefined || profile.id === null) {
        throw new UnauthorizedException('42 identity verification failed.');
      }

      return {
        providerAccountId: String(profile.id),
        email: profile.email?.trim().toLowerCase() ?? null,
        login: profile.login?.trim() ?? null,
        displayName:
          profile.usual_full_name?.trim() ??
          profile.displayname?.trim() ??
          null,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('42 authentication failed.');
    }
  }

  async resolveProfile(payload: {
    accessToken?: string;
    code?: string;
    redirectUri?: string;
  }): Promise<FortyTwoUserProfile> {
    if (payload.accessToken) {
      return this.verifyAccessToken(payload.accessToken);
    }
    if (payload.code) {
      return this.exchangeCodeForProfile(payload.code, payload.redirectUri);
    }
    throw new AppException(
      ErrorCode.VALIDATION_ERROR,
      'Provide either a 42 accessToken or an authorization code.',
      HttpStatus.BAD_REQUEST,
    );
  }
}
