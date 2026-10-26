import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { MusicEventsModule } from '../music-events/music-events.module.js';
import { PlaylistsModule } from '../playlists/playlists.module.js';
import { RealtimeGateway } from './realtime.gateway.js';
import { RealtimeModule } from './realtime.module.js';

@Module({
  imports: [AuthModule, RealtimeModule, PlaylistsModule, MusicEventsModule],
  providers: [RealtimeGateway],
})
export class RealtimeGatewayModule {}
