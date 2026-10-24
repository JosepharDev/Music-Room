import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  PlaylistEditLicense,
  PlaylistVisibility,
} from '../../generated/prisma/client.js';

const definedOrNull = (_object: object, value: unknown) => value !== undefined;

export class UpdatePlaylistDto {
  @ValidateIf(definedOrNull)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title?: string;

  @ValidateIf(definedOrNull)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(500)
  description?: string;

  @ValidateIf(definedOrNull)
  @IsEnum(PlaylistVisibility)
  visibility?: PlaylistVisibility;

  @ValidateIf(definedOrNull)
  @IsEnum(PlaylistEditLicense)
  editLicense?: PlaylistEditLicense;
}
