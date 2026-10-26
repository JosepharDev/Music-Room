import { HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';

import { PrismaService } from '../../prisma/prisma.service.js';
import { AppException } from '../../common/errors/app.exception.js';
import { ErrorCode } from '../../common/errors/error-code.js';

import {
  FacebookTokenService,
  type FacebookUserProfile,
} from './facebook-token.service.js';
import {
  FortyTwoTokenService,
  type FortyTwoUserProfile,
} from './fortytwo-token.service.js';
import { GoogleTokenService } from './google-token.service.js';
import { SessionService } from './session.service.js';

import {
  type GoogleUserProfile,
  normalizeEmail,
  OAUTH_CODE_EXPIRY_MS,
  PKCE_CHALLENGE_REGEX,
  PKCE_VERIFIER_REGEX,
  USER_PUBLIC_SELECT,
} from '../auth.constants.js';

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}

@Injectable()
export class OAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionService: SessionService,
    private readonly facebookTokenService: FacebookTokenService,
    private readonly googleTokenService: GoogleTokenService,
    private readonly fortyTwoTokenService: FortyTwoTokenService,
  ) {}

  private buildSocialUsername(
    rawName: string,
    provider: 'GOOGLE' | 'FACEBOOK' | 'FORTYTWO',
    providerAccountId: string,
  ): string {
    const normalizedName = rawName
      .trim()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 20);

    const suffix = createHash('sha256')
      .update(`${provider}:${providerAccountId}`)
      .digest('hex')
      .slice(0, 12);

    return `${normalizedName || provider.toLowerCase()}_${suffix}`;
  }

  async findOrCreateGoogleUser(googleProfile: GoogleUserProfile) {
    const email = normalizeEmail(googleProfile.email);

    const accountWhere = {
      provider_providerAccountId: {
        provider: 'GOOGLE' as const,
        providerAccountId: googleProfile.providerAccountId,
      },
    };

    const existingOAuthAccount = await this.prisma.oAuthAccount.findUnique({
      where: accountWhere,
      include: { user: { select: USER_PUBLIC_SELECT } },
    });

    if (existingOAuthAccount) {
      return existingOAuthAccount.user;
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new AppException(
        ErrorCode.OAUTH_ACCOUNT_LINK_REQUIRED,
        'A Music Room account already uses this email. Sign in with that account first.',
        HttpStatus.CONFLICT,
      );
    }

    const baseName =
      (googleProfile.username ?? '').trim() ||
      email.split('@')[0] ||
      'Google User';
    const username = this.buildSocialUsername(
      baseName,
      'GOOGLE',
      googleProfile.providerAccountId,
    );

    try {
      return await this.prisma.user.create({
        data: {
          email,
          passwordHash: null,
          username,
          emailVerified: true,
          profile: { create: {} },
          oauthAccounts: {
            create: {
              provider: 'GOOGLE',
              providerAccountId: googleProfile.providerAccountId,
            },
          },
        },
        select: USER_PUBLIC_SELECT,
      });
    } catch (error: unknown) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }

      const racedAccount = await this.prisma.oAuthAccount.findUnique({
        where: accountWhere,
        include: { user: { select: USER_PUBLIC_SELECT } },
      });

      if (racedAccount) {
        return racedAccount.user;
      }

      const emailOwner = await this.prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });

      if (emailOwner) {
        throw new AppException(
          ErrorCode.OAUTH_ACCOUNT_LINK_REQUIRED,
          'A Music Room account already uses this email. Sign in with that account first.',
          HttpStatus.CONFLICT,
        );
      }

      throw error;
    }
  }

  async createGoogleLoginCode(userId: string, codeChallenge: string) {
    if (!PKCE_CHALLENGE_REGEX.test(codeChallenge)) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Invalid PKCE code challenge.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const code = randomBytes(32).toString('base64url');
    const codeHash = createHash('sha256').update(code).digest('hex');
    const expiresAt = new Date(Date.now() + OAUTH_CODE_EXPIRY_MS);

    await this.prisma.oAuthLoginCode.create({
      data: {
        userId,
        codeHash,
        codeChallenge,
        expiresAt,
      },
    });

    return { code, expiresAt };
  }

 async exchangeGoogleLoginCode(code: string, codeVerifier: string) {
  if (
    typeof code !== 'string' ||
    code.length === 0 ||
    typeof codeVerifier !== 'string' ||
    !PKCE_VERIFIER_REGEX.test(codeVerifier)
  ) {
    throw new AppException(
      ErrorCode.INVALID_OAUTH_LOGIN_CODE,
      'Invalid or expired OAuth login code.',
      HttpStatus.UNAUTHORIZED,
    );
  }

  const codeHash = createHash('sha256').update(code).digest('hex');
  const loginCode = await this.prisma.oAuthLoginCode.findUnique({
    where: { codeHash },
    include: { user: { select: USER_PUBLIC_SELECT } },
  });

  const now = new Date();
  if (
    !loginCode ||
    loginCode.consumedAt !== null ||
    loginCode.expiresAt <= now
  ) {
    throw new AppException(
      ErrorCode.INVALID_OAUTH_LOGIN_CODE,
      'Invalid or expired OAuth login code.',
      HttpStatus.UNAUTHORIZED,
    );
  }

  const calculatedChallenge = createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');

  if (calculatedChallenge !== loginCode.codeChallenge) {
    throw new AppException(
      ErrorCode.INVALID_OAUTH_LOGIN_CODE,
      'Invalid or expired OAuth login code.',
      HttpStatus.UNAUTHORIZED,
    );
  }

  const consumed = await this.prisma.oAuthLoginCode.updateMany({
    where: {
      id: loginCode.id,
      codeHash,
      codeChallenge: calculatedChallenge,
      consumedAt: null,
      expiresAt: { gt: now },
    },
    data: { consumedAt: now },
  });

  if (consumed.count !== 1) {
    throw new AppException(
      ErrorCode.INVALID_OAUTH_LOGIN_CODE,
      'Invalid or expired OAuth login code.',
      HttpStatus.UNAUTHORIZED,
    );
  }

  return this.sessionService.createSession(loginCode.user);
}

  resolveMobileRedirectUrl(requestedRedirect?: string): URL | null {
    const configuredRedirect =
      requestedRedirect || process.env.MOBILE_OAUTH_REDIRECT_URI;

    if (!configuredRedirect) {
      if (process.env.NODE_ENV === 'production') {
        throw new AppException(
          ErrorCode.INTERNAL_SERVER_ERROR,
          'MOBILE_OAUTH_REDIRECT_URI is not configured.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      return null;
    }

    let redirectUrl: URL;
    try {
      redirectUrl = new URL(configuredRedirect);
    } catch {
      throw new AppException(
        ErrorCode.INTERNAL_SERVER_ERROR,
        'The mobile OAuth redirect URL is invalid.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const allowedSchemes = ['musicroom:', 'exp+musicroom:'];
    const isCustomScheme =
      allowedSchemes.includes(redirectUrl.protocol) ||
      (redirectUrl.protocol.endsWith(':') &&
        !['http:', 'https:', 'javascript:', 'data:', 'file:'].includes(
          redirectUrl.protocol,
        ));
    const isHttps = redirectUrl.protocol === 'https:';
    const isLocalDevelopment =
      process.env.NODE_ENV !== 'production' &&
      redirectUrl.protocol === 'http:' &&
      (['localhost', '127.0.0.1', '10.0.2.2'].includes(redirectUrl.hostname) ||
        /^192\.168\.\d{1,3}\.\d{1,3}$/.test(redirectUrl.hostname) ||
        /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(redirectUrl.hostname) ||
        /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(
          redirectUrl.hostname,
        ));

    if (!isCustomScheme && !isHttps && !isLocalDevelopment) {
      throw new AppException(
        ErrorCode.INTERNAL_SERVER_ERROR,
        'The mobile OAuth redirect must use a valid app scheme or HTTPS.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    return redirectUrl;
  }

  async loginWithFacebook(accessToken: string) {
    const facebookProfile =
      await this.facebookTokenService.verifyAccessToken(accessToken);
    const user = await this.findOrCreateFacebookUser(facebookProfile);
    return this.sessionService.createSession(user);
  }

  async findOrCreateFacebookUser(facebookProfile: FacebookUserProfile) {
    const facebookEmail = facebookProfile.email
      ? normalizeEmail(facebookProfile.email)
      : null;

    const accountWhere = {
      provider_providerAccountId: {
        provider: 'FACEBOOK' as const,
        providerAccountId: facebookProfile.providerAccountId,
      },
    };

    const existingOAuthAccount = await this.prisma.oAuthAccount.findUnique({
      where: accountWhere,
      include: { user: { select: USER_PUBLIC_SELECT } },
    });

    if (existingOAuthAccount) {
      const linkedUser = existingOAuthAccount.user;

      if (facebookEmail && !linkedUser.email) {
        const emailOwner = await this.prisma.user.findUnique({
          where: { email: facebookEmail },
          select: { id: true },
        });

        if (!emailOwner) {
          return this.prisma.user.update({
            where: { id: linkedUser.id },
            data: { email: facebookEmail, emailVerified: true },
            select: USER_PUBLIC_SELECT,
          });
        }
      }

      if (
        facebookEmail &&
        linkedUser.email === facebookEmail &&
        !linkedUser.emailVerified
      ) {
        return this.prisma.user.update({
          where: { id: linkedUser.id },
          data: { emailVerified: true },
          select: USER_PUBLIC_SELECT,
        });
      }

      return linkedUser;
    }

    if (facebookEmail) {
      const existingUser = await this.prisma.user.findUnique({
        where: { email: facebookEmail },
        select: { id: true },
      });

      if (existingUser) {
        throw new AppException(
          ErrorCode.OAUTH_ACCOUNT_LINK_REQUIRED,
          'A Music Room account already uses this email. Sign in with that account first.',
          HttpStatus.CONFLICT,
        );
      }
    }

    const displayName = (facebookProfile.name ?? '').trim();
    const baseName =
      displayName.split(/\s+/)[0] ||
      facebookEmail?.split('@')[0] ||
      'Facebook User';
    const username = this.buildSocialUsername(
      baseName,
      'FACEBOOK',
      facebookProfile.providerAccountId,
    );

    try {
      return await this.prisma.user.create({
        data: {
          email: facebookEmail,
          passwordHash: null,
          username,
          emailVerified: Boolean(facebookEmail),
          profile: { create: {} },
          oauthAccounts: {
            create: {
              provider: 'FACEBOOK',
              providerAccountId: facebookProfile.providerAccountId,
            },
          },
        },
        select: USER_PUBLIC_SELECT,
      });
    } catch (error: unknown) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }

      const racedAccount = await this.prisma.oAuthAccount.findUnique({
        where: accountWhere,
        include: { user: { select: USER_PUBLIC_SELECT } },
      });

      if (racedAccount) {
        return racedAccount.user;
      }

      if (facebookEmail) {
        const emailOwner = await this.prisma.user.findUnique({
          where: { email: facebookEmail },
          select: { id: true },
        });

        if (emailOwner) {
          throw new AppException(
            ErrorCode.OAUTH_ACCOUNT_LINK_REQUIRED,
            'A Music Room account already uses this email. Sign in with that account first.',
            HttpStatus.CONFLICT,
          );
        }
      }

      throw error;
    }
  }

  async loginWithGoogleIdToken(idToken: string) {
    const profile = await this.googleTokenService.verifyIdToken(idToken);
    const user = await this.findOrCreateGoogleUser(profile);
    return this.sessionService.createSession(user);
  }

  async linkGoogleAccount(userId: string, idToken: string) {
    const profile = await this.googleTokenService.verifyIdToken(idToken);
    return this.linkOAuthAccount(userId, 'GOOGLE', profile.providerAccountId);
  }

  async linkFacebookAccount(userId: string, accessToken: string) {
    const profile =
      await this.facebookTokenService.verifyAccessToken(accessToken);
    return this.linkOAuthAccount(userId, 'FACEBOOK', profile.providerAccountId);
  }

  buildFortyTwoAuthRedirectUrl(state: string): string {
    return this.fortyTwoTokenService.buildAuthorizationUrl(state);
  }

  async loginWithFortyTwo(payload: {
    accessToken?: string;
    code?: string;
    redirectUri?: string;
  }) {
    const profile = await this.fortyTwoTokenService.resolveProfile(payload);
    const user = await this.findOrCreateFortyTwoUser(profile);
    return this.sessionService.createSession(user);
  }

  async handleFortyTwoCallbackCode(code: string) {
    const profile =
      await this.fortyTwoTokenService.exchangeCodeForProfile(code);
    return this.findOrCreateFortyTwoUser(profile);
  }

  async linkFortyTwoAccount(
    userId: string,
    payload: {
      accessToken?: string;
      code?: string;
      redirectUri?: string;
    },
  ) {
    const profile = await this.fortyTwoTokenService.resolveProfile(payload);
    return this.linkOAuthAccount(userId, 'FORTYTWO', profile.providerAccountId);
  }

  async findOrCreateFortyTwoUser(fortyTwoProfile: FortyTwoUserProfile) {
    const fortyTwoEmail = fortyTwoProfile.email
      ? normalizeEmail(fortyTwoProfile.email)
      : null;

    const accountWhere = {
      provider_providerAccountId: {
        provider: 'FORTYTWO' as const,
        providerAccountId: fortyTwoProfile.providerAccountId,
      },
    };

    const existingOAuthAccount = await this.prisma.oAuthAccount.findUnique({
      where: accountWhere,
      include: { user: { select: USER_PUBLIC_SELECT } },
    });

    if (existingOAuthAccount) {
      const linkedUser = existingOAuthAccount.user;

      if (fortyTwoEmail && !linkedUser.email) {
        const emailOwner = await this.prisma.user.findUnique({
          where: { email: fortyTwoEmail },
          select: { id: true },
        });

        if (!emailOwner) {
          return this.prisma.user.update({
            where: { id: linkedUser.id },
            data: { email: fortyTwoEmail, emailVerified: true },
            select: USER_PUBLIC_SELECT,
          });
        }
      }

      if (
        fortyTwoEmail &&
        linkedUser.email === fortyTwoEmail &&
        !linkedUser.emailVerified
      ) {
        return this.prisma.user.update({
          where: { id: linkedUser.id },
          data: { emailVerified: true },
          select: USER_PUBLIC_SELECT,
        });
      }

      return linkedUser;
    }

    if (fortyTwoEmail) {
      const existingUser = await this.prisma.user.findUnique({
        where: { email: fortyTwoEmail },
        select: { id: true },
      });

      if (existingUser) {
        throw new AppException(
          ErrorCode.OAUTH_ACCOUNT_LINK_REQUIRED,
          'A Music Room account already uses this email. Sign in with that account first.',
          HttpStatus.CONFLICT,
        );
      }
    }

    const baseName =
      (fortyTwoProfile.login ?? '').trim() ||
      (fortyTwoProfile.displayName ?? '').trim().split(/\s+/)[0] ||
      fortyTwoEmail?.split('@')[0] ||
      '42 User';
    const username = this.buildSocialUsername(
      baseName,
      'FORTYTWO',
      fortyTwoProfile.providerAccountId,
    );

    try {
      return await this.prisma.user.create({
        data: {
          email: fortyTwoEmail,
          passwordHash: null,
          username,
          emailVerified: Boolean(fortyTwoEmail),
          profile: { create: {} },
          oauthAccounts: {
            create: {
              provider: 'FORTYTWO',
              providerAccountId: fortyTwoProfile.providerAccountId,
            },
          },
        },
        select: USER_PUBLIC_SELECT,
      });
    } catch (error: unknown) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }

      const racedAccount = await this.prisma.oAuthAccount.findUnique({
        where: accountWhere,
        include: { user: { select: USER_PUBLIC_SELECT } },
      });

      if (racedAccount) {
        return racedAccount.user;
      }

      if (fortyTwoEmail) {
        const emailOwner = await this.prisma.user.findUnique({
          where: { email: fortyTwoEmail },
          select: { id: true },
        });

        if (emailOwner) {
          throw new AppException(
            ErrorCode.OAUTH_ACCOUNT_LINK_REQUIRED,
            'A Music Room account already uses this email. Sign in with that account first.',
            HttpStatus.CONFLICT,
          );
        }
      }

      throw error;
    }
  }

  private async linkOAuthAccount(
    userId: string,
    provider: 'GOOGLE' | 'FACEBOOK' | 'FORTYTWO',
    providerAccountId: string,
  ) {
    const existing = await this.prisma.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: {
          provider,
          providerAccountId,
        },
      },
      select: {
        userId: true,
      },
    });

    if (existing) {
      if (existing.userId === userId) {
        throw new AppException(
          ErrorCode.SOCIAL_ACCOUNT_ALREADY_LINKED,
          'This social account is already linked to your user.',
          HttpStatus.CONFLICT,
        );
      }

      throw new AppException(
        ErrorCode.SOCIAL_ACCOUNT_LINKED_TO_ANOTHER_USER,
        'This social account is linked to another user.',
        HttpStatus.CONFLICT,
      );
    }

    try {
      await this.prisma.oAuthAccount.create({
        data: {
          userId,
          provider,
          providerAccountId,
        },
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new AppException(
          ErrorCode.SOCIAL_ACCOUNT_LINKED_TO_ANOTHER_USER,
          'This social account is linked to another user.',
          HttpStatus.CONFLICT,
        );
      }

      throw error;
    }

    return {
      data: {
        provider: provider.toLowerCase(),
        linked: true,
      },
    };
  }
}