import { IsEnum, IsString, MaxLength, ValidateIf } from 'class-validator';
import {
  MusicEventStatus,
  MusicEventVisibility,
} from '../../generated/prisma/client.js';
import { VotingSettingsDto } from './voting-settings.dto.js';

export class UpdateMusicEventDto extends VotingSettingsDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  title?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(MusicEventVisibility)
  visibility?: MusicEventVisibility;

  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(MusicEventStatus)
  status?: MusicEventStatus;
}
