import {
  IsDateString,
  IsEnum,
  IsLatitude,
  IsLongitude,
  IsNumber,
  Matches,
  Min,
  ValidateIf,
} from 'class-validator';
import { VotingLicense } from '../../generated/prisma/client.js';

export class VotingSettingsDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(VotingLicense)
  votingLicense?: VotingLicense;

  @ValidateIf((_object, value) => value !== undefined)
  @IsLatitude()
  latitude?: number;

  @ValidateIf((_object, value) => value !== undefined)
  @IsLongitude()
  longitude?: number;

  @ValidateIf((_object, value) => value !== undefined)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.01)
  radiusKm?: number;

  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true, strictSeparator: true })
  @Matches(/(Z|[+-]\d{2}:\d{2})$/)
  votingStartsAt?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsDateString({ strict: true, strictSeparator: true })
  @Matches(/(Z|[+-]\d{2}:\d{2})$/)
  votingEndsAt?: string;
}
