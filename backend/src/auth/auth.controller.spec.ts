import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller.js';
import { AuthService } from './services/auth.service.js';
import { SessionService } from './services/session.service.js';
import { VerificationService } from './services/verification.service.js';
import { TokenService } from './services/token.service.js';

describe('AuthController', () => {
  let controller: AuthController;
  const auth = {
    register: vi.fn(),
    login: vi.fn(),
    getCurrentUser: vi.fn(),
  };
  const sessions = { refresh: vi.fn(), logout: vi.fn() };
  const verification = {
    verifyEmail: vi.fn(),
    resendVerificationEmail: vi.fn(),
    addEmailToCurrentUser: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: SessionService, useValue: sessions },
        { provide: VerificationService, useValue: verification },
        { provide: TokenService, useValue: {} },
      ],
    }).compile();
    controller = module.get(AuthController);
  });

  it('delegates register, login, refresh, and logout', () => {
    const registerDto = {
      email: 'a@b.com',
      password: 'x',
      confirmPassword: 'x',
      username: 'user',
    };
    const loginDto = { email: 'a@b.com', password: 'x' };
    const refreshDto = { refreshToken: 'token' };
    auth.register.mockReturnValue('register');
    auth.login.mockReturnValue('login');
    sessions.refresh.mockReturnValue('refresh');
    sessions.logout.mockReturnValue('logout');

    expect(controller.register(registerDto)).toBe('register');
    expect(controller.login(loginDto)).toBe('login');
    expect(controller.refresh(refreshDto)).toBe('refresh');
    expect(controller.logout(refreshDto)).toBe('logout');
    expect(auth.register).toHaveBeenCalledWith(registerDto);
    expect(auth.login).toHaveBeenCalledWith(loginDto);
    expect(sessions.refresh).toHaveBeenCalledWith(refreshDto);
    expect(sessions.logout).toHaveBeenCalledWith('token');
  });

  it('delegates current-user and verification endpoints', async () => {
    await controller.me({ id: 'user-1' });
    await controller.verifyEmail({ email: 'a@b.com', code: '123456' });
    await controller.resendVerification({ email: 'a@b.com' });
    await controller.addEmailToCurrentUser({ id: 'user-1' }, { email: 'new@b.com' });
    await controller.forgotPassword({ email: 'a@b.com' });
    await controller.resetPassword({
      email: 'a@b.com',
      otp: '123456',
      password: 'new-password',
    });

    expect(auth.getCurrentUser).toHaveBeenCalledWith('user-1');
    expect(verification.verifyEmail).toHaveBeenCalledWith(
      'a@b.com',
      '123456',
    );
    expect(verification.resendVerificationEmail).toHaveBeenCalledWith(
      'a@b.com',
    );
    expect(verification.addEmailToCurrentUser).toHaveBeenCalledWith(
      'user-1',
      'new@b.com',
    );
    expect(verification.forgotPassword).toHaveBeenCalledWith('a@b.com');
    expect(verification.resetPassword).toHaveBeenCalledWith(
      'a@b.com',
      '123456',
      'new-password',
    );
  });
});
