import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from './error-code.js';

export class AppException extends HttpException {
  constructor(
    code: ErrorCode,
    message: string,
    status: HttpStatus,
    details: unknown = null,
  ) {
    super(
      {
        error: {
          code,
          message,
          details,
        },
      },
      status,
    );
  }
}