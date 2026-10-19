import { IsString, Matches } from 'class-validator';
import {PKCE_CHALLENGE_REGEX,PKCE_VERIFIER_REGEX} from  '../auth.constants.js'
export class GoogleOAuthExchangeDto {
  @IsString()
  @Matches(PKCE_CHALLENGE_REGEX)
  code!: string;

  @IsString()
  @Matches(PKCE_VERIFIER_REGEX)
  codeVerifier!: string;
}