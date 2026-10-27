import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
  Query,
} from '@nestjs/common';

import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { UuidParamPipe } from '../common/pipes/uuid-param.pipe.js';
import { CreateEventInvitationDto } from './dto/create-event-invitation.dto.js';
import { CreateMusicEventDto } from './dto/create-music-event.dto.js';
import { CreateTrackSuggestionDto } from './dto/create-track-suggestion.dto.js';
import { ListMusicEventsQueryDto } from './dto/list-music-events-query.dto.js';
import { ListTracksQueryDto } from './dto/list-tracks-query.dto.js';
import { MusicEventsService } from './music-events.service.js';
import { UpdateMusicEventDto } from './dto/update-music-event.dto.js';
import { VoteLocationDto } from './dto/vote-location.dto.js';
import { AdvancePlaybackDto } from './dto/advance-playback.dto.js';

@Controller('api/v1/music-events')
@UseGuards(JwtAuthGuard)
export class MusicEventsController {
  constructor(private readonly musicEventsService: MusicEventsService) {}

  @Post()
  createEvent(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateMusicEventDto,
  ) {
    return this.musicEventsService.createEvent(user.id, dto);
  }

  @Get()
  listEvents(
    @CurrentUser() user: { id: string },
    @Query() query: ListMusicEventsQueryDto,
  ) {
    return this.musicEventsService.listEvents(user.id, query.limit);
  }

  @Get(':eventId')
  getEvent(
    @Param('eventId', UuidParamPipe) eventId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.musicEventsService.getEvent(eventId, user.id);
  }

  @Post(':eventId/invitations')
  inviteUser(
    @Param('eventId', UuidParamPipe) eventId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: CreateEventInvitationDto,
  ) {
    return this.musicEventsService.inviteUser(eventId, user.id, dto);
  }

  @Post(':eventId/tracks')
  suggestTrack(
    @Param('eventId', UuidParamPipe) eventId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: CreateTrackSuggestionDto,
  ) {
    return this.musicEventsService.suggestTrack(eventId, user.id, dto);
  }

  @Get(':eventId/tracks')
  listTracks(
    @Param('eventId', UuidParamPipe) eventId: string,
    @CurrentUser() user: { id: string },
    @Query() query: ListTracksQueryDto,
  ) {
    return this.musicEventsService.listQueuedTracks(
      eventId,
      user.id,
      query.limit,
    );
  }

  @Post(':eventId/tracks/:trackId/votes')
  voteForTrack(
    @Param('eventId', UuidParamPipe) eventId: string,
    @Param('trackId', UuidParamPipe) trackId: string,
    @CurrentUser() user: { id: string },
    @Body() location: VoteLocationDto,
  ) {
    return this.musicEventsService.voteForTrack(
      eventId,
      trackId,
      user.id,
      location,
    );
  }

  @Delete(':eventId/tracks/:trackId/votes')
  removeVote(
    @Param('eventId', UuidParamPipe) eventId: string,
    @Param('trackId', UuidParamPipe) trackId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.musicEventsService.removeVote(eventId, trackId, user.id);
  }

  @Patch(':eventId')
  updateEvent(
    @Param('eventId', UuidParamPipe) eventId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateMusicEventDto,
  ) {
    return this.musicEventsService.updateEvent(eventId, user.id, dto);
  }

  @Delete(':eventId')
  deleteEvent(
    @Param('eventId', UuidParamPipe) eventId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.musicEventsService.deleteEvent(eventId, user.id);
  }

  @Delete(':eventId/invitations/:inviteeId')
  revokeInvitation(
    @Param('eventId', UuidParamPipe) eventId: string,
    @Param('inviteeId', UuidParamPipe) inviteeId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.musicEventsService.revokeInvitation(
      eventId,
      inviteeId,
      user.id,
    );
  }

  @Delete(':eventId/tracks/:trackId')
  removeTrack(
    @Param('eventId', UuidParamPipe) eventId: string,
    @Param('trackId', UuidParamPipe) trackId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.musicEventsService.removeTrack(eventId, trackId, user.id);
  }

  @Get(':eventId/state')
  getState(
    @Param('eventId', UuidParamPipe) eventId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.musicEventsService.getState(eventId, user.id);
  }

  @Post(':eventId/playback/advance')
  advancePlayback(
    @Param('eventId', UuidParamPipe) eventId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: AdvancePlaybackDto,
  ) {
    return this.musicEventsService.advancePlayback(
      eventId,
      user.id,
      dto.expectedPlaybackVersion,
    );
  }
}
