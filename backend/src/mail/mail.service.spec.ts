import { Test, TestingModule } from '@nestjs/testing';
import { MailService } from './mail.service.js';

describe('MailService', () => {
  let service: MailService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [MailService],
    }).compile();

    service = module.get<MailService>(MailService);
  });

  it('sends a verification email with the supplied recipient and code', async () => {
    const sendMail = vi.fn().mockResolvedValue(undefined);
    (service as unknown as { transporter: { sendMail: typeof sendMail } }).transporter.sendMail =
      sendMail;

    await service.sendVerificationEmail('user@example.com', '123456');

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'user@example.com',
        subject: 'Verify your Music Room account',
        text: expect.stringContaining('123456'),
      }),
    );
  });

  it('sends a password reset email with the supplied recipient and token', async () => {
    const sendMail = vi.fn().mockResolvedValue(undefined);
    (service as unknown as { transporter: { sendMail: typeof sendMail } }).transporter.sendMail =
      sendMail;

    await service.sendPasswordResetEmail('user@example.com', 'reset-token');

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'user@example.com',
        subject: 'Reset your Music Room password',
        text: expect.stringContaining('reset-token'),
      }),
    );
  });
});
