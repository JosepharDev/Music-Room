import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';

import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { UuidParamPipe } from '../common/pipes/uuid-param.pipe.js';
import { CreateFriendRequestDto } from './dto/create-friend-request.dto.js';
import { SearchPeopleQueryDto } from './dto/search-people-query.dto.js';
import { FriendsService } from './friends.service.js';

@Controller('api/v1/friends')
@UseGuards(JwtAuthGuard)
export class FriendsController {
  constructor(private readonly friendsService: FriendsService) {}

  @Get()
  listFriends(@CurrentUser() user: { id: string }) {
    return this.friendsService.listFriends(user.id);
  }

  @Get('users')
  searchPeople(
    @CurrentUser() user: { id: string },
    @Query() query: SearchPeopleQueryDto,
  ) {
    return this.friendsService.searchPeople(user.id, query);
  }

  @Post('requests')
  createRequest(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateFriendRequestDto,
  ) {
    return this.friendsService.createRequest(user.id, dto.userId);
  }

  @Post('requests/:userId/accept')
  acceptRequest(
    @CurrentUser() user: { id: string },
    @Param('userId', UuidParamPipe) requesterId: string,
  ) {
    return this.friendsService.acceptRequest(user.id, requesterId);
  }

  @Delete('requests/:userId')
  cancelOrDeclineRequest(
    @CurrentUser() user: { id: string },
    @Param('userId', UuidParamPipe) otherUserId: string,
  ) {
    return this.friendsService.cancelOrDeclineRequest(user.id, otherUserId);
  }

  @Delete(':userId')
  removeFriend(
    @CurrentUser() user: { id: string },
    @Param('userId', UuidParamPipe) friendId: string,
  ) {
    return this.friendsService.removeFriend(user.id, friendId);
  }
}
