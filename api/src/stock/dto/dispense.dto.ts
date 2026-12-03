import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class DispenseDto {
  @IsInt()
  @Min(1)
  medicineId!: number;

  @IsInt()
  @Min(1)
  @Max(100000)
  quantity!: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}