import 'dotenv/config';
import { HttpStatus, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import connectPgSimple from 'connect-pg-simple';
import session from 'express-session';
import pg from 'pg';
import passport from 'passport';

import { AppModule } from './app.module.js';
import { AppException } from './common/errors/app.exception.js';
import { ErrorCode } from './common/errors/error-code.js';
import { GlobalExceptionFilter } from './common/errors/global-exception.filter.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // for cors browser error
  app.enableCors({
    origin: true,
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],
  });

  const oauthSessionSecret = process.env.OAUTH_SESSION_SECRET;
  const databaseUrl = process.env.DATABASE_URL;

  if (!oauthSessionSecret) {
    throw new Error('OAUTH_SESSION_SECRET is not configured.');
  }
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not configured.');
  }

  const PgSession = connectPgSimple(session);
  const sessionPool = new pg.Pool({ connectionString: databaseUrl });

  app.use(
    session({
      secret: oauthSessionSecret,
      resave: false,
      saveUninitialized: false,
      store: new PgSession({
        pool: sessionPool,
        tableName: 'user_sessions',
        createTableIfMissing: true,
      }),
      cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 10 * 60 * 1000,
      },
    }),
  );

  app.use(passport.initialize());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) =>
        new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Validation failed.',
          HttpStatus.BAD_REQUEST,
          errors.map((error) => ({
            field: error.property,
            constraints: error.constraints,
          })),
        ),
    }),
  );

  app.useGlobalFilters(new GlobalExceptionFilter());

  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
  app.enableShutdownHooks();
  app.getHttpServer().once('close', () => {
    void sessionPool.end();
  });
}

await bootstrap();
