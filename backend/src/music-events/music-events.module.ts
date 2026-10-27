import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { MusicEventsController } from './music-events.controller.js';
import { MusicEventsService } from './music-events.service.js';

@Module({
  imports: [AuthModule, PrismaModule, RealtimeModule],
  controllers: [MusicEventsController],
  providers: [MusicEventsService],
  exports: [MusicEventsService],
})
export class MusicEventsModule {}
