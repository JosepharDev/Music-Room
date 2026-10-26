import { IsLatitude, IsLongitude, ValidateIf } from 'class-validator';

export class VoteLocationDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsLatitude()
  latitude?: number;

  @ValidateIf((_object, value) => value !== undefined)
  @IsLongitude()
  longitude?: number;
}
