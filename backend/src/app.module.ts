import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { MobileActionLoggingInterceptor } from './common/logging/mobile-action-logging.interceptor.js';
import { ApiDocsModule } from './docs/api-docs.module.js';
import { FriendsModule } from './friends/friends.module.js';
import { MusicEventsModule } from './music-events/music-events.module.js';
import { PlaylistsModule } from './playlists/playlists.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProfilesModule } from './profiles/profiles.module.js';
import { RealtimeGatewayModule } from './realtime/realtime-gateway.module.js';

@Module({
  imports: [
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 100,
      },
    ]),
    ApiDocsModule,
    AuthModule,
    PrismaModule,
    ProfilesModule,
    FriendsModule,
    PlaylistsModule,
    MusicEventsModule,
    RealtimeGatewayModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: MobileActionLoggingInterceptor,
    },
  ],
})
export class AppModule {}
