import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class GoogleIdTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(8192)
  idToken: string;
}