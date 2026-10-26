import { Test, TestingModule } from '@nestjs/testing';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { TokenService } from '../auth/services/token.service.js';
import { FriendsController } from './friends.controller.js';
import { FriendsService } from './friends.service.js';

describe('FriendsController', () => {
  let controller: FriendsController;
  const friendsService = {
    listFriends: vi.fn(),
    searchPeople: vi.fn(),
    createRequest: vi.fn(),
    acceptRequest: vi.fn(),
    cancelOrDeclineRequest: vi.fn(),
    removeFriend: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [FriendsController],
      providers: [
        { provide: FriendsService, useValue: friendsService },
        { provide: TokenService, useValue: {} },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(FriendsController);
  });

  it('delegates listFriends and searchPeople', async () => {
    friendsService.listFriends.mockResolvedValue('friends-list');
    friendsService.searchPeople.mockResolvedValue('search-results');

    await expect(controller.listFriends({ id: 'user-1' })).resolves.toBe(
      'friends-list',
    );
    await expect(
      controller.searchPeople({ id: 'user-1' }, { query: 'bob', limit: 10 }),
    ).resolves.toBe('search-results');

    expect(friendsService.listFriends).toHaveBeenCalledWith('user-1');
    expect(friendsService.searchPeople).toHaveBeenCalledWith('user-1', {
      query: 'bob',
      limit: 10,
    });
  });

  it('delegates friend request creation, acceptance, cancellation, and removal', async () => {
    friendsService.createRequest.mockResolvedValue('created');
    friendsService.acceptRequest.mockResolvedValue('accepted');
    friendsService.cancelOrDeclineRequest.mockResolvedValue('cancelled');
    friendsService.removeFriend.mockResolvedValue('removed');

    await expect(
      controller.createRequest({ id: 'user-1' }, { userId: 'user-2' }),
    ).resolves.toBe('created');
    await expect(
      controller.acceptRequest({ id: 'user-1' }, 'user-2'),
    ).resolves.toBe('accepted');
    await expect(
      controller.cancelOrDeclineRequest({ id: 'user-1' }, 'user-2'),
    ).resolves.toBe('cancelled');
    await expect(
      controller.removeFriend({ id: 'user-1' }, 'user-2'),
    ).resolves.toBe('removed');

    expect(friendsService.createRequest).toHaveBeenCalledWith(
      'user-1',
      'user-2',
    );
    expect(friendsService.acceptRequest).toHaveBeenCalledWith(
      'user-1',
      'user-2',
    );
    expect(friendsService.cancelOrDeclineRequest).toHaveBeenCalledWith(
      'user-1',
      'user-2',
    );
    expect(friendsService.removeFriend).toHaveBeenCalledWith(
      'user-1',
      'user-2',
    );
  });
});
