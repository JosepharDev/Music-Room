import 'reflect-metadata';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ProfileVisibility } from '../../generated/prisma/client.js';

export { ProfileVisibility };

export class ProfileVisibilityDto {
  @ValidateIf((o, value) => value !== undefined)
  @IsEnum(ProfileVisibility)
  username?: ProfileVisibility;

  @ValidateIf((o, value) => value !== undefined)
  @IsEnum(ProfileVisibility)
  email?: ProfileVisibility;

  @ValidateIf((o, value) => value !== undefined)
  @IsEnum(ProfileVisibility)
  city?: ProfileVisibility;

  @ValidateIf((o, value) => value !== undefined)
  @IsEnum(ProfileVisibility)
  country?: ProfileVisibility;

  @ValidateIf((o, value) => value !== undefined)
  @IsEnum(ProfileVisibility)
  age?: ProfileVisibility;

  @ValidateIf((o, value) => value !== undefined)
  @IsEnum(ProfileVisibility)
  musicalPreferences?: ProfileVisibility;
}

export class UpdateProfileDto {
  @ValidateIf((o, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  username?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(150)
  age?: number | null;

  @ValidateIf((o, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  musicalPreferences?: string[];

  @ValidateIf((o, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => ProfileVisibilityDto)
  visibility?: ProfileVisibilityDto;
}