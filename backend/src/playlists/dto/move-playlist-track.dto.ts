import { IsInt, Min } from 'class-validator';

export class MovePlaylistTrackDto {
  @IsInt()
  @Min(0)
  targetPosition: number;

  @IsInt()
  @Min(0)
  expectedVersion: number;
}
