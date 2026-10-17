import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import type { GoogleUserProfile } from '../auth.constants.js'

@Injectable()
export class GoogleTokenService {
  private readonly clientId = process.env.GOOGLE_CLIENT_ID;
  private readonly client = new OAuth2Client(this.clientId);

  async verifyIdToken(idToken: string): Promise<GoogleUserProfile> {
    if (!this.clientId) {
      throw new InternalServerErrorException(
        'Google authentication is not configured.',
      );
    }

    try {
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: this.clientId,
      });

      const payload = ticket.getPayload();

      if (!payload?.sub || !payload.email) {
        throw new UnauthorizedException(
          'Invalid Google ID token.',
        );
      }

      if (payload.email_verified !== true) {
        throw new UnauthorizedException(
          'Google account must have a verified email.',
        );
      }

      return {
        providerAccountId: payload.sub,
        email: payload.email.trim().toLowerCase(),
        emailVerified: true,
        username: payload.given_name ?? payload.name ?? '',
        picture: payload.picture,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }

      throw new UnauthorizedException(
        'Invalid Google ID token.',
      );
    }
  }
}