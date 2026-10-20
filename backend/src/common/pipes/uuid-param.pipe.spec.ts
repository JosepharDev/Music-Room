import { HttpStatus } from '@nestjs/common';

import { ErrorCode } from '../errors/error-code.js';
import { UuidParamPipe } from './uuid-param.pipe.js';

describe('UuidParamPipe', () => {
  const pipe = new UuidParamPipe();

  it('accepts UUIDs', () => {
    const value = '550e8400-e29b-41d4-a716-446655440000';

    expect(pipe.transform(value)).toBe(value);
  });

  it('rejects invalid UUIDs with the standard validation payload', () => {
    try {
      pipe.transform('not-a-uuid');
      throw new Error('Expected transform to throw');
    } catch (error) {
      expect(error).toMatchObject({
        response: {
          error: {
            code: ErrorCode.VALIDATION_ERROR,
            message: 'Invalid user ID.',
            details: null,
          },
        },
        status: HttpStatus.BAD_REQUEST,
      });
    }
  });
});
