import { Test, TestingModule } from '@nestjs/testing';

import { PrismaService } from '../prisma/prisma.service.js';
import { ProfilesService } from './profiles.service.js';
import { ProfileVisibility } from './dto/update-profile.dto.js';

describe('ProfilesService', () => {
  let service: ProfilesService;
  const prisma = {
    profile: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    friendship: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(async (callback) => callback(prisma)),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProfilesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(ProfilesService);
  });

  it('returns all profile values and visibility preferences to the owner', async () => {
    prisma.profile.findUnique.mockResolvedValue({
      id: 'profile-1',
      userId: 'user-1',
      city: 'Oujda',
      country: 'Morocco',
      age: 25,
      musicalPreferences: ['Rock'],
      usernameVisibility: ProfileVisibility.PUBLIC,
      emailVisibility: ProfileVisibility.PRIVATE,
      cityVisibility: ProfileVisibility.FRIENDS,
      countryVisibility: ProfileVisibility.PUBLIC,
      ageVisibility: ProfileVisibility.PRIVATE,
      musicalPreferencesVisibility: ProfileVisibility.PUBLIC,
      user: {
        username: 'nabil',
        email: 'nabil@example.com',
      },
    });

    const result = await service.getProfile('user-1', 'user-1');
    expect(result).toEqual({
      data: {
        profile: {
          username: 'nabil',
          email: 'nabil@example.com',
          city: 'Oujda',
          country: 'Morocco',
          age: 25,
          musicalPreferences: ['Rock'],
          visibility: {
            username: ProfileVisibility.PUBLIC,
            email: ProfileVisibility.PRIVATE,
            city: ProfileVisibility.FRIENDS,
            country: ProfileVisibility.PUBLIC,
            age: ProfileVisibility.PRIVATE,
            musicalPreferences: ProfileVisibility.PUBLIC,
          },
        },
      },
    });
  });

  it('exposes only public fields and hides private/friends fields to non-owners', async () => {
    prisma.profile.findUnique.mockResolvedValue({
      id: 'profile-1',
      userId: 'user-1',
      city: 'Oujda',
      country: 'Morocco',
      age: 25,
      musicalPreferences: ['Rock'],
      usernameVisibility: ProfileVisibility.PUBLIC,
      emailVisibility: ProfileVisibility.PRIVATE,
      cityVisibility: ProfileVisibility.FRIENDS,
      countryVisibility: ProfileVisibility.PUBLIC,
      ageVisibility: ProfileVisibility.PRIVATE,
      musicalPreferencesVisibility: ProfileVisibility.PRIVATE,
      user: {
        username: 'nabil',
        email: 'nabil@example.com',
      },
    });

    const result = await service.getProfile('user-1', 'user-2');
    expect(result.data.profile).toEqual({
      username: 'nabil',
      country: 'Morocco',
    });
    expect(result.data.profile).not.toHaveProperty('email');
    expect(result.data.profile).not.toHaveProperty('city');
    expect(result.data.profile).not.toHaveProperty('age');
    expect(result.data.profile).not.toHaveProperty('musicalPreferences');
    expect(result.data.profile).not.toHaveProperty('visibility');
  });

  it('exposes friends-only fields to an accepted friend', async () => {
    prisma.profile.findUnique.mockResolvedValue({
      id: 'profile-1',
      userId: 'user-1',
      city: 'Oujda',
      country: 'Morocco',
      age: 25,
      musicalPreferences: ['Rock'],
      usernameVisibility: ProfileVisibility.PUBLIC,
      emailVisibility: ProfileVisibility.FRIENDS,
      cityVisibility: ProfileVisibility.FRIENDS,
      countryVisibility: ProfileVisibility.PRIVATE,
      ageVisibility: ProfileVisibility.PRIVATE,
      musicalPreferencesVisibility: ProfileVisibility.FRIENDS,
      user: { username: 'nabil', email: 'nabil@example.com' },
    });
    prisma.friendship.findUnique.mockResolvedValue({ status: 'ACCEPTED' });

    const result = await service.getProfile('user-1', 'user-2');

    expect(result.data.profile).toEqual({
      username: 'nabil',
      email: 'nabil@example.com',
      city: 'Oujda',
      musicalPreferences: ['Rock'],
    });
  });

  it('updates profile fields, handles uniqueness for username, and supports null clearing & whitespace rejection', async () => {
    prisma.profile.findUnique.mockResolvedValue({ id: 'profile-1' });
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.profile.update.mockResolvedValue({
      id: 'profile-1',
      userId: 'user-1',
      city: null,
      country: 'Morocco',
      age: null,
      musicalPreferences: ['Jazz'],
      usernameVisibility: ProfileVisibility.PUBLIC,
      emailVisibility: ProfileVisibility.PRIVATE,
      cityVisibility: ProfileVisibility.PRIVATE,
      countryVisibility: ProfileVisibility.PRIVATE,
      ageVisibility: ProfileVisibility.PRIVATE,
      musicalPreferencesVisibility: ProfileVisibility.PRIVATE,
      user: {
        username: 'nabil_updated',
        email: 'nabil@example.com',
      },
    });

    await service.updateProfile('user-1', {
      username: 'nabil_updated',
      city: null,
      age: null,
      musicalPreferences: [' Jazz ', '', 'Jazz'],
    });

    expect(prisma.profile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1' },
        data: expect.objectContaining({
          city: null,
          age: null,
          musicalPreferences: ['Jazz'],
        }),
      }),
    );

    // Reject whitespace-only username
    await expect(
      service.updateProfile('user-1', { username: '   ' }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('rejects empty updates with validation error', async () => {
    prisma.profile.findUnique.mockResolvedValue({ id: 'profile-1' });

    await expect(
      service.updateProfile('user-1', {}),
    ).rejects.toMatchObject({
      status: 400,
      response: {
        error: {
          code: 'VALIDATION_ERROR',
        },
      },
    });
  });

  it('returns not found when profile does not exist', async () => {
    prisma.profile.findUnique.mockResolvedValue(null);

    await expect(service.getProfile('user-1', 'user-1')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('rejects username update when username is already taken (P2002 or query check)', async () => {
    prisma.profile.findUnique.mockResolvedValue({ id: 'profile-1' });
    prisma.user.findFirst.mockResolvedValue({ id: 'user-2' });

    await expect(
      service.updateProfile('user-1', { username: 'taken' }),
    ).rejects.toMatchObject({
      status: 409,
      response: {
        error: {
          code: 'USERNAME_ALREADY_EXISTS',
        },
      },
    });

    // Test database unique violation (P2002) fallback
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.$transaction.mockRejectedValueOnce({ code: 'P2002' });

    await expect(
      service.updateProfile('user-1', { username: 'taken2' }),
    ).rejects.toMatchObject({
      status: 409,
      response: {
        error: {
          code: 'USERNAME_ALREADY_EXISTS',
        },
      },
    });
  });
});
