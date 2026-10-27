import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';

import { AuthController } from './auth.controller.js';
import { OAuthController } from './oauth.controller.js';

import { AuthService } from './services/auth.service.js';
import { SessionService } from './services/session.service.js';
import { VerificationService } from './services/verification.service.js';
import { OAuthService } from './services/oauth.service.js';

import { TokenService } from './services/token.service.js';
import { FacebookTokenService } from './services/facebook-token.service.js';
import { FortyTwoTokenService } from './services/fortytwo-token.service.js';
import { GoogleTokenService } from './services/google-token.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { GoogleOAuthStartGuard } from './guards/google-oauth-start.guard.js';
import { GoogleStrategy } from './strategies/google.strategy.js';

import { MailModule } from '../mail/mail.module.js';

@Module({
  imports: [MailModule, PassportModule.register({ session: false })],
  controllers: [AuthController, OAuthController],
  providers: [
    AuthService,
    SessionService,
    VerificationService,
    OAuthService,
    TokenService,
    JwtAuthGuard,
    GoogleOAuthStartGuard,
    GoogleStrategy,
    FacebookTokenService,
    FortyTwoTokenService,
    GoogleTokenService,
  ],
  exports: [JwtAuthGuard, TokenService, AuthService],
})
export class AuthModule {}
