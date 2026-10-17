import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

export class FacebookAuthDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  accessToken: string;
}