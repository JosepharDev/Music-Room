import { HttpStatus, Injectable } from '@nestjs/common';

import { AppException } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { FriendshipStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ProfileVisibility, UpdateProfileDto } from './dto/update-profile.dto.js';

@Injectable()
export class ProfilesService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(targetUserId: string, viewerId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId: targetUserId },
      select: {
        id: true,
        userId: true,
        city: true,
        country: true,
        age: true,
        musicalPreferences: true,
        usernameVisibility: true,
        emailVisibility: true,
        cityVisibility: true,
        countryVisibility: true,
        ageVisibility: true,
        musicalPreferencesVisibility: true,
        user: {
          select: {
            username: true,
            email: true,
          },
        },
      },
    });

    if (!profile) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Profile not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    const isOwner = targetUserId === viewerId;
    const isFriend =
      !isOwner && (await this.isAcceptedFriend(targetUserId, viewerId));

    return {
      data: {
        profile: this.filterProfile(profile, isOwner, isFriend),
      },
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const existingProfile = await this.prisma.profile.findUnique({
      where: { userId: userId },
      select: { id: true },
    });

    if (!existingProfile) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Profile not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    const hasFields =
      dto.username !== undefined ||
      dto.city !== undefined ||
      dto.country !== undefined ||
      dto.age !== undefined ||
      dto.musicalPreferences !== undefined ||
      (dto.visibility !== undefined &&
        Object.values(dto.visibility).some((v) => v !== undefined));

    if (!hasFields) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'At least one profile field is required.',
        HttpStatus.BAD_REQUEST,
      );
    }

    let trimmedUsername: string | undefined;
    if (dto.username !== undefined) {
      trimmedUsername = dto.username.trim();
      if (!trimmedUsername) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          'Username cannot be empty or whitespace only.',
          HttpStatus.BAD_REQUEST,
        );
      }
      const existingUser = await this.prisma.user.findFirst({
        where: {
          username: trimmedUsername,
          NOT: { id: userId },
        },
        select: { id: true },
      });

      if (existingUser) {
        throw new AppException(
          ErrorCode.USERNAME_ALREADY_EXISTS,
          'An account with this username already exists.',
          HttpStatus.CONFLICT,
        );
      }
    }

    const normalizedCity =
      dto.city === undefined
        ? undefined
        : dto.city === null
        ? null
        : dto.city.trim() === ''
        ? null
        : dto.city.trim();

    const normalizedCountry =
      dto.country === undefined
        ? undefined
        : dto.country === null
        ? null
        : dto.country.trim() === ''
        ? null
        : dto.country.trim();

    const normalizedPreferences =
      dto.musicalPreferences === undefined
        ? undefined
        : Array.from(
            new Set(
              dto.musicalPreferences
                .map((p) => p.trim())
                .filter((p) => p.length > 0),
            ),
          );

    const profileData: any = {
      ...(normalizedCity !== undefined && { city: normalizedCity }),
      ...(normalizedCountry !== undefined && { country: normalizedCountry }),
      ...(dto.age !== undefined && { age: dto.age }),
      ...(normalizedPreferences !== undefined && {
        musicalPreferences: normalizedPreferences,
      }),
      ...(dto.visibility?.username !== undefined && {
        usernameVisibility: dto.visibility.username,
      }),
      ...(dto.visibility?.email !== undefined && {
        emailVisibility: dto.visibility.email,
      }),
      ...(dto.visibility?.city !== undefined && {
        cityVisibility: dto.visibility.city,
      }),
      ...(dto.visibility?.country !== undefined && {
        countryVisibility: dto.visibility.country,
      }),
      ...(dto.visibility?.age !== undefined && {
        ageVisibility: dto.visibility.age,
      }),
      ...(dto.visibility?.musicalPreferences !== undefined && {
        musicalPreferencesVisibility: dto.visibility.musicalPreferences,
      }),
    };

    try {
      const updatedProfile = await this.prisma.$transaction(async (tx) => {
        if (trimmedUsername !== undefined) {
          await tx.user.update({
            where: { id: userId },
            data: { username: trimmedUsername },
          });
        }

        return tx.profile.update({
          where: { userId: userId },
          data: profileData,
          select: {
            id: true,
            userId: true,
            city: true,
            country: true,
            age: true,
            musicalPreferences: true,
            usernameVisibility: true,
            emailVisibility: true,
            cityVisibility: true,
            countryVisibility: true,
            ageVisibility: true,
            musicalPreferencesVisibility: true,
            user: {
              select: {
                username: true,
                email: true,
              },
            },
          },
        });
      });

      return {
        data: {
          profile: this.filterProfile(updatedProfile, true, false),
        },
      };
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new AppException(
          ErrorCode.USERNAME_ALREADY_EXISTS,
          'An account with this username already exists.',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  private async isAcceptedFriend(targetUserId: string, viewerId: string) {
    const [userOneId, userTwoId] =
      targetUserId < viewerId
        ? [targetUserId, viewerId]
        : [viewerId, targetUserId];
    const friendship = await this.prisma.friendship.findUnique({
      where: { userOneId_userTwoId: { userOneId, userTwoId } },
      select: { status: true },
    });
    return friendship?.status === FriendshipStatus.ACCEPTED;
  }

  private isFieldVisible(
    visibility: ProfileVisibility,
    isOwner: boolean,
    isFriend: boolean,
  ): boolean {
    if (isOwner) {
      return true;
    }
    if (visibility === ProfileVisibility.PUBLIC) {
      return true;
    }
    return visibility === ProfileVisibility.FRIENDS && isFriend;
  }

  private filterProfile(
    profile: {
      city: string | null;
      country: string | null;
      age: number | null;
      musicalPreferences: string[];
      usernameVisibility: ProfileVisibility;
      emailVisibility: ProfileVisibility;
      cityVisibility: ProfileVisibility;
      countryVisibility: ProfileVisibility;
      ageVisibility: ProfileVisibility;
      musicalPreferencesVisibility: ProfileVisibility;
      user: {
        username: string;
        email: string | null;
      };
    },
    isOwner: boolean,
    isFriend: boolean,
  ) {
    const result: any = {};

    if (this.isFieldVisible(profile.usernameVisibility, isOwner, isFriend)) {
      result.username = profile.user.username;
    }
    if (this.isFieldVisible(profile.emailVisibility, isOwner, isFriend)) {
      result.email = profile.user.email;
    }
    if (this.isFieldVisible(profile.cityVisibility, isOwner, isFriend)) {
      result.city = profile.city;
    }
    if (this.isFieldVisible(profile.countryVisibility, isOwner, isFriend)) {
      result.country = profile.country;
    }
    if (this.isFieldVisible(profile.ageVisibility, isOwner, isFriend)) {
      result.age = profile.age;
    }
    if (
      this.isFieldVisible(
        profile.musicalPreferencesVisibility,
        isOwner,
        isFriend,
      )
    ) {
      result.musicalPreferences = profile.musicalPreferences;
    }

    if (isOwner) {
      result.visibility = {
        username: profile.usernameVisibility,
        email: profile.emailVisibility,
        city: profile.cityVisibility,
        country: profile.countryVisibility,
        age: profile.ageVisibility,
        musicalPreferences: profile.musicalPreferencesVisibility,
      };
    }

    return result;
  }
}
