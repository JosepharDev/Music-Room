import { HttpStatus, Injectable, PipeTransform } from '@nestjs/common';

import { AppException } from '../errors/app.exception.js';
import { ErrorCode } from '../errors/error-code.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class UuidParamPipe implements PipeTransform<string, string> {
  transform(value: string) {
    if (!UUID_PATTERN.test(value)) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Invalid user ID.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return value;
  }
}
