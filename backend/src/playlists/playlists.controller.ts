import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { UuidParamPipe } from '../common/pipes/uuid-param.pipe.js';
import { AddPlaylistTrackDto } from './dto/add-playlist-track.dto.js';
import { CreatePlaylistInvitationDto } from './dto/create-playlist-invitation.dto.js';
import { CreatePlaylistDto } from './dto/create-playlist.dto.js';
import { ListPlaylistsQueryDto } from './dto/list-playlists-query.dto.js';
import { MovePlaylistTrackDto } from './dto/move-playlist-track.dto.js';
import { RemovePlaylistTrackDto } from './dto/remove-playlist-track.dto.js';
import { UpdatePlaylistDto } from './dto/update-playlist.dto.js';
import { PlaylistsService } from './playlists.service.js';

@Controller('api/v1/playlists')
@UseGuards(JwtAuthGuard)
export class PlaylistsController {
  constructor(private readonly playlistsService: PlaylistsService) {}

  @Post()
  createPlaylist(
    @CurrentUser() user: { id: string },
    @Body() dto: CreatePlaylistDto,
  ) {
    return this.playlistsService.createPlaylist(user.id, dto);
  }

  @Get()
  listPlaylists(
    @CurrentUser() user: { id: string },
    @Query() query: ListPlaylistsQueryDto,
  ) {
    return this.playlistsService.listPlaylists(user.id, query.limit);
  }

  @Get(':playlistId')
  getPlaylist(
    @Param('playlistId', UuidParamPipe) playlistId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.playlistsService.getPlaylist(playlistId, user.id);
  }

  @Patch(':playlistId')
  updatePlaylist(
    @Param('playlistId', UuidParamPipe) playlistId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: UpdatePlaylistDto,
  ) {
    return this.playlistsService.updatePlaylist(playlistId, user.id, dto);
  }

  @Delete(':playlistId')
  deletePlaylist(
    @Param('playlistId', UuidParamPipe) playlistId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.playlistsService.deletePlaylist(playlistId, user.id);
  }

  @Post(':playlistId/invitations')
  inviteUser(
    @Param('playlistId', UuidParamPipe) playlistId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: CreatePlaylistInvitationDto,
  ) {
    return this.playlistsService.inviteUser(playlistId, user.id, dto);
  }

  @Delete(':playlistId/invitations/:inviteeId')
  revokeInvitation(
    @Param('playlistId', UuidParamPipe) playlistId: string,
    @Param('inviteeId', UuidParamPipe) inviteeId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.playlistsService.revokeInvitation(
      playlistId,
      inviteeId,
      user.id,
    );
  }

  @Get(':playlistId/tracks')
  listTracks(
    @Param('playlistId', UuidParamPipe) playlistId: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.playlistsService.listTracks(playlistId, user.id);
  }

  @Post(':playlistId/tracks')
  addTrack(
    @Param('playlistId', UuidParamPipe) playlistId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: AddPlaylistTrackDto,
  ) {
    return this.playlistsService.addTrack(playlistId, user.id, dto);
  }

  @Patch(':playlistId/tracks/:trackId/position')
  moveTrack(
    @Param('playlistId', UuidParamPipe) playlistId: string,
    @Param('trackId', UuidParamPipe) trackId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: MovePlaylistTrackDto,
  ) {
    return this.playlistsService.moveTrack(
      playlistId,
      trackId,
      user.id,
      dto,
    );
  }

  @Delete(':playlistId/tracks/:trackId')
  removeTrack(
    @Param('playlistId', UuidParamPipe) playlistId: string,
    @Param('trackId', UuidParamPipe) trackId: string,
    @CurrentUser() user: { id: string },
    @Query() query: RemovePlaylistTrackDto,
  ) {
    return this.playlistsService.removeTrack(
      playlistId,
      trackId,
      user.id,
      query,
    );
  }
}
