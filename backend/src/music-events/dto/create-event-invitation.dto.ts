import { IsUUID } from 'class-validator';

export class CreateEventInvitationDto {
  @IsUUID('4')
  inviteeId: string;
}
