import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Prisma } from '../../generated/prisma/client.js';
import { ErrorCode } from './error-code.js';
import { GlobalExceptionFilter } from './global-exception.filter.js';

function host() {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  return {
    value: {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost,
    status,
    json,
  };
}

describe('GlobalExceptionFilter', () => {
  const filter = new GlobalExceptionFilter();

  it('maps throttling and HTTP exceptions', () => {
    const throttled = host();
    filter.catch(new ThrottlerException(), throttled.value);
    expect(throttled.status).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS);
    expect(throttled.json).toHaveBeenCalledWith({
      error: {
        code: ErrorCode.RATE_LIMIT_EXCEEDED,
        message: 'Too many requests. Please try again later.',
        details: null,
      },
    });

    const http = host();
    const exception = new HttpException('boom', 418);
    filter.catch(exception, http.value);
    expect(http.status).toHaveBeenCalledWith(418);
    expect(http.json).toHaveBeenCalledWith(exception.getResponse());
  });

  it.each([
    [['email'], ErrorCode.EMAIL_ALREADY_EXISTS],
    [['username'], ErrorCode.USERNAME_ALREADY_EXISTS],
    [['provider', 'providerAccountId'], ErrorCode.RESOURCE_ALREADY_EXISTS],
  ])('maps P2002 target %j', (target, code) => {
    const response = host();
    const exception = new Prisma.PrismaClientKnownRequestError('unique', {
      code: 'P2002',
      clientVersion: 'test',
      meta: { target },
    });

    filter.catch(exception, response.value);

    expect(response.status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ code }),
      }),
    );
  });

  it('maps P2025 and unknown errors', () => {
    const notFound = host();
    filter.catch(
      new Prisma.PrismaClientKnownRequestError('missing', {
        code: 'P2025',
        clientVersion: 'test',
      }),
      notFound.value,
    );
    expect(notFound.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);

    const unknown = host();
    filter.catch(new Error('boom'), unknown.value);
    expect(unknown.status).toHaveBeenCalledWith(
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
    expect(unknown.json).toHaveBeenCalledWith({
      error: {
        code: ErrorCode.INTERNAL_SERVER_ERROR,
        message: 'An unexpected error occurred.',
        details: null,
      },
    });
  });
});
