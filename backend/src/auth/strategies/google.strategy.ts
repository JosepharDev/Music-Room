import type { GoogleUserProfile } from '../auth.constants.js'
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import {
  Profile,
  Strategy,
} from 'passport-google-oauth20';

@Injectable()
export class GoogleStrategy extends PassportStrategy(
  Strategy,
  'google',
) {
  constructor() {
    const clientID = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const callbackURL = process.env.GOOGLE_CALLBACK_URL;

    if (!clientID || !clientSecret || !callbackURL) {
      throw new Error(
        'Google OAuth environment variables are missing.',
      );
    }

    super({
      clientID,
      clientSecret,
      callbackURL,
      scope: ['email', 'profile'],
      state: true,
    });
  }

  async validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
  ): Promise<GoogleUserProfile> {
    const email = profile.emails?.[0]?.value
      ?.trim()
      .toLowerCase();

    const googleData = profile._json as {
      email_verified?: boolean;
    };

    if (!email || googleData.email_verified !== true) {
      throw new UnauthorizedException(
        'Google account must have a verified email.',
      );
    }

    return {
      providerAccountId: profile.id,
      email,
      emailVerified: true,
      username:
        profile.name?.givenName ?? profile.displayName ?? '',
      picture: profile.photos?.[0]?.value,
    };
  }
}
