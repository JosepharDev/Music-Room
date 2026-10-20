
import {
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request } from 'express';

import { AppException } from '../../common/errors/app.exception.js';
import { ErrorCode } from '../../common/errors/error-code.js';

import {PKCE_CHALLENGE_REGEX} from  '../auth.constants.js'


@Injectable()
export class GoogleOAuthStartGuard extends AuthGuard('google') {
  override async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request>();

    const codeChallenge = request.query.code_challenge;
    const mobileState = request.query.mobile_state;

 
    if (
      typeof codeChallenge !== 'string' ||
      !PKCE_CHALLENGE_REGEX.test(codeChallenge)
    ) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'A valid PKCE code_challenge is required.',
        HttpStatus.BAD_REQUEST,
      );
    }

    // The mobile app generates a random 32-byte state,
    // encoded as Base64URL.
    if (
      typeof mobileState !== 'string' ||
      !PKCE_CHALLENGE_REGEX.test(mobileState)
    ) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'A valid mobile_state is required.',
        HttpStatus.BAD_REQUEST,
      );
    }

    // Bind both values to this browser OAuth session
    // before Passport redirects the user to Google.
    const redirectUri = request.query.redirect_uri;
    if (typeof redirectUri === 'string' && redirectUri.trim().length > 0) {
      request.session.oauthRedirectUri = redirectUri.trim();
    }

    request.session.oauthCodeChallenge = codeChallenge;
    request.session.oauthMobileState = mobileState;

    try {
      // Save first so the values exist before the redirect.
      await new Promise<void>((resolve, reject) => {
        request.session.save((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      });
    } catch {
      throw new AppException(
        ErrorCode.INTERNAL_SERVER_ERROR,
        'Unable to initialize the OAuth session.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return super.canActivate(context) as Promise<boolean>;
  }
}
