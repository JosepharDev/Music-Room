import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';

export interface FacebookUserProfile {
  providerAccountId: string;
  email: string | null;
  name: string | null;
}

interface FacebookDebugTokenResponse {
  data?: {
    app_id?: string;
    type?: string;
    application?: string;
    is_valid?: boolean;
    user_id?: string;
    expires_at?: number;
  };
}

interface FacebookMeResponse {
  id?: string;
  name?: string;
  email?: string;
}

@Injectable()
export class FacebookTokenService {
  private readonly appId =
    process.env.FACEBOOK_APP_ID;

  private readonly appSecret =
    process.env.FACEBOOK_APP_SECRET;

  async verifyAccessToken(
    userAccessToken: string,
  ): Promise<FacebookUserProfile> {
    if (!this.appId || !this.appSecret) {
      throw new InternalServerErrorException(
        'Facebook authentication is not configured.',
      );
    }

    try {
      // Verify the token using Meta's debug_token endpoint.
      const debugUrl = new URL(
        'https://graph.facebook.com/debug_token',
      );

      debugUrl.searchParams.set(
        'input_token',
        userAccessToken,
      );

      debugUrl.searchParams.set(
        'access_token',
        `${this.appId}|${this.appSecret}`,
      );

      const debugResponse = await fetch(debugUrl);

      if (!debugResponse.ok) {
        throw new UnauthorizedException(
          'Invalid Facebook access token.',
        );
      }

      const debugData =
        (await debugResponse.json()) as
          FacebookDebugTokenResponse;

      const token = debugData.data;

      if (
        !token?.is_valid ||
        token.app_id !== this.appId ||
        !token.user_id
      ) {
        throw new UnauthorizedException(
          'Invalid Facebook access token.',
        );
      }

      if (
        token.expires_at &&
        token.expires_at <= Math.floor(Date.now() / 1000)
      ) {
        throw new UnauthorizedException(
          'Facebook access token has expired.',
        );
      }

      const meUrl = new URL(
        'https://graph.facebook.com/me',
      );

      meUrl.searchParams.set(
        'fields',
        'id,name,email',
      );

      meUrl.searchParams.set(
        'access_token',
        userAccessToken,
      );

      const meResponse = await fetch(meUrl);

      if (!meResponse.ok) {
        throw new UnauthorizedException(
          'Could not retrieve Facebook profile.',
        );
      }

      const profile =
        (await meResponse.json()) as FacebookMeResponse;

      if (
        !profile.id ||
        profile.id !== token.user_id
      ) {
        throw new UnauthorizedException(
          'Facebook identity verification failed.',
        );
      }

      return {
        providerAccountId: profile.id,
        email: profile.email ?? null,
        name: profile.name ?? null,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }

      throw new UnauthorizedException(
        'Facebook authentication failed.',
      );
    }
  }
}
