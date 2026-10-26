import { IsUUID } from 'class-validator';

export class CreatePlaylistInvitationDto {
  @IsUUID('4')
  inviteeId: string;
}
