import { HttpStatus, Injectable } from '@nestjs/common';
import {
  FriendshipStatus,
  Prisma,
  ProfileVisibility,
} from '../generated/prisma/client.js';

import { AppException } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SearchPeopleQueryDto } from './dto/search-people-query.dto.js';

const personSelect = {
  id: true,
  username: true,
  profile: { select: { usernameVisibility: true } },
} satisfies Prisma.UserSelect;

const friendshipInclude = {
  userOne: { select: personSelect },
  userTwo: { select: personSelect },
} satisfies Prisma.FriendshipInclude;

type Person = Prisma.UserGetPayload<{ select: typeof personSelect }>;
type FriendshipWithPeople = Prisma.FriendshipGetPayload<{
  include: typeof friendshipInclude;
}>;

@Injectable()
export class FriendsService {
  constructor(private readonly prisma: PrismaService) {}

  async listFriends(userId: string) {
    const belongsToUser = {
      OR: [{ userOneId: userId }, { userTwoId: userId }],
    } satisfies Prisma.FriendshipWhereInput;

    const [friends, incomingRequests, outgoingRequests] = await Promise.all([
      this.prisma.friendship.findMany({
        where: { ...belongsToUser, status: FriendshipStatus.ACCEPTED },
        include: friendshipInclude,
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.friendship.findMany({
        where: {
          ...belongsToUser,
          status: FriendshipStatus.PENDING,
          requestedById: { not: userId },
        },
        include: friendshipInclude,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.friendship.findMany({
        where: { status: FriendshipStatus.PENDING, requestedById: userId },
        include: friendshipInclude,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      data: {
        friends: friends.map((friendship) => this.friendView(friendship, userId)),
        incomingRequests: incomingRequests.map((friendship) =>
          this.requestView(friendship, userId),
        ),
        outgoingRequests: outgoingRequests.map((friendship) =>
          this.requestView(friendship, userId),
        ),
      },
    };
  }

  async searchPeople(userId: string, query: SearchPeopleQueryDto) {
    const trimmed = query.query.trim();
    if (trimmed.length < 2) {
      throw this.invalid('Search query must be at least 2 characters.');
    }

    const users = await this.prisma.user.findMany({
      where: {
        id: { not: userId },
        username: { contains: trimmed, mode: 'insensitive' },
        profile: { is: { usernameVisibility: ProfileVisibility.PUBLIC } },
      },
      orderBy: { username: 'asc' },
      take: query.limit ?? 10,
      select: { id: true, username: true },
    });
    return { data: { users } };
  }

  async createRequest(requesterId: string, recipientId: string) {
    if (requesterId === recipientId) {
      throw this.invalid('You cannot send a friend request to yourself.');
    }

    try {
      const friendship = await this.prisma.$transaction(async (tx) => {
        await this.lockUsers(tx, requesterId, recipientId);
        const recipient = await tx.user.findUnique({
          where: { id: recipientId },
          select: { id: true },
        });
        if (!recipient) throw this.notFound('User not found.');

        const [userOneId, userTwoId] = this.pair(requesterId, recipientId);
        const existing = await tx.friendship.findUnique({
          where: { userOneId_userTwoId: { userOneId, userTwoId } },
        });
        if (existing?.status === FriendshipStatus.ACCEPTED) {
          throw this.conflict('You are already friends.');
        }
        if (existing) {
          throw this.conflict(
            existing.requestedById === requesterId
              ? 'A friend request is already pending.'
              : 'This user already sent you a friend request. Accept it instead.',
          );
        }

        return tx.friendship.create({
          data: { userOneId, userTwoId, requestedById: requesterId },
          include: friendshipInclude,
        });
      });
      return { data: { request: this.requestView(friendship, requesterId) } };
    } catch (error) {
      this.mapDuplicate(error, 'A friend request is already pending.');
    }
  }

  async acceptRequest(userId: string, requesterId: string) {
    const friendship = await this.prisma.$transaction(async (tx) => {
      await this.lockUsers(tx, userId, requesterId);
      const [userOneId, userTwoId] = this.pair(userId, requesterId);
      const existing = await tx.friendship.findUnique({
        where: { userOneId_userTwoId: { userOneId, userTwoId } },
      });
      if (!existing || existing.status !== FriendshipStatus.PENDING) {
        throw this.notFound('Friend request not found.');
      }
      if (existing.requestedById === userId) {
        throw this.forbidden('Only the request recipient can accept it.');
      }
      return tx.friendship.update({
        where: { id: existing.id },
        data: { status: FriendshipStatus.ACCEPTED },
        include: friendshipInclude,
      });
    });
    return { data: { friend: this.friendView(friendship, userId) } };
  }

  async cancelOrDeclineRequest(userId: string, otherUserId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUsers(tx, userId, otherUserId);
      const [userOneId, userTwoId] = this.pair(userId, otherUserId);
      const existing = await tx.friendship.findUnique({
        where: { userOneId_userTwoId: { userOneId, userTwoId } },
      });
      if (!existing || existing.status !== FriendshipStatus.PENDING) {
        throw this.notFound('Friend request not found.');
      }
      await tx.friendship.delete({ where: { id: existing.id } });
    });
    return { data: { deleted: true } };
  }

  async removeFriend(userId: string, friendId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUsers(tx, userId, friendId);
      const [userOneId, userTwoId] = this.pair(userId, friendId);
      const existing = await tx.friendship.findUnique({
        where: { userOneId_userTwoId: { userOneId, userTwoId } },
      });
      if (!existing || existing.status !== FriendshipStatus.ACCEPTED) {
        throw this.notFound('Friendship not found.');
      }
      await tx.friendship.delete({ where: { id: existing.id } });
    });
    return { data: { deleted: true } };
  }

  private pair(first: string, second: string): [string, string] {
    return first < second ? [first, second] : [second, first];
  }

  private async lockUsers(
    tx: Prisma.TransactionClient,
    first: string,
    second: string,
  ) {
    await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "User"
      WHERE "id" IN (${first}, ${second})
      ORDER BY "id"
      FOR UPDATE
    `;
  }

  private other(friendship: FriendshipWithPeople, userId: string): Person {
    return friendship.userOneId === userId
      ? friendship.userTwo
      : friendship.userOne;
  }

  private userView(person: Person, isAcceptedFriend: boolean) {
    const visibility =
      person.profile?.usernameVisibility ?? ProfileVisibility.PUBLIC;
    const canSeeUsername =
      visibility === ProfileVisibility.PUBLIC ||
      (isAcceptedFriend && visibility === ProfileVisibility.FRIENDS);
    return { id: person.id, username: canSeeUsername ? person.username : null };
  }

  private friendView(friendship: FriendshipWithPeople, userId: string) {
    return {
      ...this.userView(this.other(friendship, userId), true),
      since: friendship.updatedAt,
    };
  }

  private requestView(friendship: FriendshipWithPeople, userId: string) {
    return {
      id: friendship.id,
      user: this.userView(this.other(friendship, userId), false),
      createdAt: friendship.createdAt,
    };
  }

  private invalid(message: string) {
    return new AppException(ErrorCode.VALIDATION_ERROR, message, HttpStatus.BAD_REQUEST);
  }

  private forbidden(message: string) {
    return new AppException(ErrorCode.FORBIDDEN, message, HttpStatus.FORBIDDEN);
  }

  private notFound(message: string) {
    return new AppException(ErrorCode.NOT_FOUND, message, HttpStatus.NOT_FOUND);
  }

  private conflict(message: string) {
    return new AppException(
      ErrorCode.RESOURCE_ALREADY_EXISTS,
      message,
      HttpStatus.CONFLICT,
    );
  }

  private mapDuplicate(error: unknown, message: string): never {
    if (typeof error === 'object' && error !== null && 'code' in error) {
      if (error.code === 'P2002') {
        throw this.conflict(message);
      }
      if (error.code === 'P2003') {
        throw this.notFound('User not found.');
      }
    }
    throw error;
  }
}
