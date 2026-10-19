import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';

import { TokenService } from '../auth/services/token.service.js';
import { GlobalExceptionFilter } from '../common/errors/global-exception.filter.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { ProfilesController } from './profiles.controller.js';
import { ProfilesService } from './profiles.service.js';

describe('ProfilesController', () => {
  let controller: ProfilesController;
  let app: INestApplication;
  const profilesService = {
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProfilesController],
      providers: [
        { provide: ProfilesService, useValue: profilesService },
        { provide: TokenService, useValue: {} },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = module.createNestApplication();
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
    controller = module.get(ProfilesController);
  });

  afterEach(async () => {
    await app.close();
  });

  it('delegates current profile GET route', async () => {
    profilesService.getProfile.mockResolvedValue('profile');
    await expect(controller.getCurrentProfile({ id: 'user-1' })).resolves.toBe('profile');
    expect(profilesService.getProfile).toHaveBeenCalledWith('user-1', 'user-1');
  });

  it('delegates userId GET route', async () => {
    profilesService.getProfile.mockResolvedValue('profile');
    await expect(controller.getProfile('user-2', { id: 'user-1' })).resolves.toBe('profile');
    expect(profilesService.getProfile).toHaveBeenCalledWith('user-2', 'user-1');
  });

  it('delegates profile PATCH to the authenticated user', async () => {
    const dto = { city: 'Oujda' };
    profilesService.updateProfile.mockResolvedValue('updated');
    await expect(controller.updateCurrentProfile({ id: 'user-1' }, dto)).resolves.toBe('updated');
    expect(profilesService.updateProfile).toHaveBeenCalledWith('user-1', dto);
  });

  it('returns a VALIDATION_ERROR for an invalid UUID on GET /:userId', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/profiles/not-a-uuid')
      .expect(400);

    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid user ID.',
        details: null,
      },
    });
  });
});