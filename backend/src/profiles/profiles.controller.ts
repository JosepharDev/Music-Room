import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';

import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { UuidParamPipe } from '../common/pipes/uuid-param.pipe.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { ProfilesService } from './profiles.service.js';

@Controller('api/v1/profiles')
@UseGuards(JwtAuthGuard)
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Get()
  getCurrentProfile(@CurrentUser() user: { id: string }) {
    return this.profilesService.getProfile(user.id, user.id);
  }

  @Get(':userId')
  getProfile(
    @Param('userId', UuidParamPipe) userId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.profilesService.getProfile(userId, user.id);
  }

  @Patch()
  updateCurrentProfile(
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateProfileDto,
  ) {
    return this.profilesService.updateProfile(user.id, dto);
  }
}