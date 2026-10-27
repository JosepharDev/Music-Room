import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class FortyTwoAuthDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  accessToken?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  redirectUri?: string;
}
