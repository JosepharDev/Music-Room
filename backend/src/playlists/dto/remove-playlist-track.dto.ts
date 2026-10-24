import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

export class RemovePlaylistTrackDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  expectedVersion?: number;
}
