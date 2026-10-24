import {
  IsInt,
  IsUrl,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateTrackSuggestionDto {
  @IsString()
  @MaxLength(300)
  title: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  artist?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @IsPositive()
  @Max(86_400)
  durationSeconds?: number;

  @ValidateIf((_object, value) => value !== undefined)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2048)
  sourceUrl?: string;
}
