import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';

import { randomBytes } from 'crypto';
import { GoogleOAuthExchangeDto } from './dto/google-oauth-exchange.dto.js';
import { FacebookAuthDto } from './dto/facebook-auth.dto.js';
import { FortyTwoAuthDto } from './dto/fortytwo-auth.dto.js';
import { GoogleIdTokenDto } from './dto/google-id-token.dto.js';
import { OAuthService } from './services/oauth.service.js';
import { GoogleOAuthStartGuard } from './guards/google-oauth-start.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import {
  PKCE_CHALLENGE_REGEX,
  type GoogleUserProfile,
} from './auth.constants.js';
import { AppException } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';


@Controller('api/v1/auth')
export class OAuthController {
  constructor(private readonly oauthService: OAuthService) {}

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Get('google')
  @UseGuards(GoogleOAuthStartGuard)
  googleAuth() {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  async googleAuthCallback(
    @Req() req: Request & { user?: GoogleUserProfile },
    @Res() res: Response,
  ) {
    const codeChallenge = req.session.oauthCodeChallenge;
    const mobileState = req.session.oauthMobileState;
    const redirectUri = req.session.oauthRedirectUri;

    delete req.session.oauthCodeChallenge;
    delete req.session.oauthMobileState;
    delete req.session.oauthRedirectUri;
    await new Promise<void>((resolve, reject) => {
      req.session.save((err) => (err ? reject(err) : resolve()));
    });

    if (!req.user || !codeChallenge || !mobileState) {
      throw new AppException(
        ErrorCode.INVALID_OAUTH_LOGIN_CODE,
        'Invalid or expired OAuth login attempt.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const redirectUrl = this.oauthService.resolveMobileRedirectUrl(redirectUri);

    try {
      const user = await this.oauthService.findOrCreateGoogleUser(req.user);
      const loginCode = await this.oauthService.createGoogleLoginCode(
        user.id,
        codeChallenge,
      );

      if (!redirectUrl) {
        return res.status(HttpStatus.OK).json({
          data: {
            code: loginCode.code,
            state: mobileState,
            expiresAt: loginCode.expiresAt,
          },
        });
      }

      redirectUrl.searchParams.set('code', loginCode.code);
      redirectUrl.searchParams.set('state', mobileState);
      return res.redirect(HttpStatus.FOUND, redirectUrl.toString());
    } catch (error) {
      if (redirectUrl && error instanceof AppException) {
        const response = error.getResponse();
        const errorCode =
          typeof response === 'object' &&
          response !== null &&
          'error' in response &&
          typeof response.error === 'object' &&
          response.error !== null &&
          'code' in response.error &&
          typeof response.error.code === 'string'
            ? response.error.code
            : 'oauth_failed';
        redirectUrl.searchParams.set('error', errorCode);
        redirectUrl.searchParams.set('state', mobileState);
        return res.redirect(HttpStatus.FOUND, redirectUrl.toString());
      }
      throw error;
    }
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('google/exchange')
  @HttpCode(HttpStatus.OK)
  exchangeGoogleLoginCode(@Body() dto: GoogleOAuthExchangeDto) {
    return this.oauthService.exchangeGoogleLoginCode(
      dto.code,
      dto.codeVerifier,
    );
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('facebook')
  @HttpCode(HttpStatus.OK)
  loginWithFacebook(@Body() dto: FacebookAuthDto) {
    return this.oauthService.loginWithFacebook(dto.accessToken);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('social/google')
  @HttpCode(HttpStatus.OK)
  loginWithGoogleIdToken(@Body() dto: GoogleIdTokenDto) {
    return this.oauthService.loginWithGoogleIdToken(dto.idToken);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('social/google/link')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  linkGoogleAccount(
    @CurrentUser() user: { id: string },
    @Body() dto: GoogleIdTokenDto,
  ) {
    return this.oauthService.linkGoogleAccount(user.id, dto.idToken);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('social/facebook/link')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  linkFacebookAccount(
    @CurrentUser() user: { id: string },
    @Body() dto: FacebookAuthDto,
  ) {
    return this.oauthService.linkFacebookAccount(user.id, dto.accessToken);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Get('42')
  async fortyTwoAuth(@Req() req: Request, @Res() res: Response) {
    const codeChallenge = req.query.code_challenge;
    const mobileState = req.query.mobile_state;
    const redirectUri = req.query.redirect_uri;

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

    if (typeof redirectUri === 'string' && redirectUri.trim().length > 0) {
      req.session.oauthRedirectUri = redirectUri.trim();
    }

    const csrfState = randomBytes(24).toString('base64url');
    req.session.oauthCodeChallenge = codeChallenge;
    req.session.oauthMobileState = mobileState;
    req.session.oauthCsrfState = csrfState;

    await new Promise<void>((resolve, reject) => {
      req.session.save((err) => (err ? reject(err) : resolve()));
    });

    const authorizeUrl =
      this.oauthService.buildFortyTwoAuthRedirectUrl(csrfState);
    return res.redirect(HttpStatus.FOUND, authorizeUrl);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Get('42/callback')
  async fortyTwoAuthCallback(@Req() req: Request, @Res() res: Response) {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';

    const codeChallenge = req.session.oauthCodeChallenge;
    const mobileState = req.session.oauthMobileState;
    const redirectUri = req.session.oauthRedirectUri;
    const expectedState = req.session.oauthCsrfState;

    delete req.session.oauthCodeChallenge;
    delete req.session.oauthMobileState;
    delete req.session.oauthRedirectUri;
    delete req.session.oauthCsrfState;
    await new Promise<void>((resolve, reject) => {
      req.session.save((err) => (err ? reject(err) : resolve()));
    });

    if (!code) {
      throw new AppException(
        ErrorCode.INVALID_OAUTH_LOGIN_CODE,
        'Invalid or expired OAuth login attempt.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (!expectedState && !codeChallenge && !mobileState) {
      const session = await this.oauthService.loginWithFortyTwo({ code });
      return res.status(HttpStatus.OK).json(session);
    }

    if (
      !state ||
      !expectedState ||
      state !== expectedState ||
      !codeChallenge ||
      !mobileState
    ) {
      throw new AppException(
        ErrorCode.INVALID_OAUTH_LOGIN_CODE,
        'Invalid or expired OAuth login attempt.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const redirectUrl = this.oauthService.resolveMobileRedirectUrl(redirectUri);

    try {
      const user = await this.oauthService.handleFortyTwoCallbackCode(code);
      const loginCode = await this.oauthService.createGoogleLoginCode(
        user.id,
        codeChallenge,
      );

      if (!redirectUrl) {
        return res.status(HttpStatus.OK).json({
          data: {
            code: loginCode.code,
            state: mobileState,
            expiresAt: loginCode.expiresAt,
          },
        });
      }

      redirectUrl.searchParams.set('code', loginCode.code);
      redirectUrl.searchParams.set('state', mobileState);
      return res.redirect(HttpStatus.FOUND, redirectUrl.toString());
    } catch (error) {
      if (redirectUrl && error instanceof AppException) {
        const response = error.getResponse();
        const errorCode =
          typeof response === 'object' &&
          response !== null &&
          'error' in response &&
          typeof response.error === 'object' &&
          response.error !== null &&
          'code' in response.error &&
          typeof response.error.code === 'string'
            ? response.error.code
            : 'oauth_failed';
        redirectUrl.searchParams.set('error', errorCode);
        redirectUrl.searchParams.set('state', mobileState);
        return res.redirect(HttpStatus.FOUND, redirectUrl.toString());
      }
      throw error;
    }
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('42/exchange')
  @HttpCode(HttpStatus.OK)
  exchangeFortyTwoLoginCode(@Body() dto: GoogleOAuthExchangeDto) {
    return this.oauthService.exchangeGoogleLoginCode(
      dto.code,
      dto.codeVerifier,
    );
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('social/42')
  @HttpCode(HttpStatus.OK)
  loginWithFortyTwo(@Body() dto: FortyTwoAuthDto) {
    return this.oauthService.loginWithFortyTwo(dto);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('social/42/link')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  linkFortyTwoAccount(
    @CurrentUser() user: { id: string },
    @Body() dto: FortyTwoAuthDto,
  ) {
    return this.oauthService.linkFortyTwoAccount(user.id, dto);
  }
}