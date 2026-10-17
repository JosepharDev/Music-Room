
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

import { Prisma } from '../../generated/prisma/client.js';
import { ThrottlerException } from '@nestjs/throttler';
import { ErrorCode } from './error-code.js';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();

    // 1. Rate-limit errors
    if (exception instanceof ThrottlerException) {
      response.status(HttpStatus.TOO_MANY_REQUESTS).json({
        error: {
          code: ErrorCode.RATE_LIMIT_EXCEEDED,
          message: 'Too many requests. Please try again later.',
          details: null,
        },
      });

      return;
    }

    // 2. Application and HTTP errors
    if (exception instanceof HttpException) {
      response
        .status(exception.getStatus())
        .json(exception.getResponse());

      return;
    }

    // 3. Prisma errors
    if (
      exception instanceof Prisma.PrismaClientKnownRequestError
    ) {
      this.handlePrismaError(exception, response);
      return;
    }

    // 4. Unexpected errors
    console.error(exception);

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      error: {
        code: ErrorCode.INTERNAL_SERVER_ERROR,
        message: 'An unexpected error occurred.',
        details: null,
      },
    });
  }

  private handlePrismaError(
    exception: Prisma.PrismaClientKnownRequestError,
    response: any,
  ) {
    switch (exception.code) {
      case 'P2002': {
        const target = exception.meta?.target;
        const targetText = Array.isArray(target)
          ? target.join(',').toLowerCase()
          : typeof target === 'string'
            ? target.toLowerCase()
            : '';

        let code: ErrorCode;
        let message: string;

        if (targetText.includes('email')) {
          code = ErrorCode.EMAIL_ALREADY_EXISTS;
          message = 'An account with this email already exists.';
        } else if (targetText.includes('username')) {
          code = ErrorCode.USERNAME_ALREADY_EXISTS;
          message = 'This username is already taken.';
        } else {
          code = ErrorCode.RESOURCE_ALREADY_EXISTS;
          message = 'A resource with these values already exists.';
        }

        response.status(HttpStatus.CONFLICT).json({
          error: {
            code,
            message,
            details: null,
          },
        });
        return;
      }

      case 'P2025':
        response.status(HttpStatus.NOT_FOUND).json({
          error: {
            code: ErrorCode.NOT_FOUND,
            message: 'The requested resource was not found.',
            details: null,
          },
        });
        return;

      default:
        console.error(exception);

        response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
          error: {
            code: ErrorCode.INTERNAL_SERVER_ERROR,
            message: 'An unexpected error occurred.',
            details: null,
          },
        });
    }
  }
}
