import { IsInt, Min } from 'class-validator';

export class AdvancePlaybackDto {
  @IsInt()
  @Min(0)
  expectedPlaybackVersion: number;
}
