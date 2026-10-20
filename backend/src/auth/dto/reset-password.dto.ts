import {
  IsEmail,
  IsNotEmpty,
  Matches,
  IsString,
  MinLength,
} from 'class-validator';

export class ResetPasswordDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{6}$/)
  otp: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  password: string;
}