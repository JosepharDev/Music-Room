import { Module } from '@nestjs/common';

import { RealtimeService } from './realtime.service.js';

/**
 * Publisher side of realtime delivery. Feature modules import it to emit
 * events. It has no dependencies, so it cannot create an import cycle with
 * the gateway, which depends on the feature modules for access checks.
 */
@Module({
  providers: [RealtimeService],
  exports: [RealtimeService],
})
export class RealtimeModule {}
