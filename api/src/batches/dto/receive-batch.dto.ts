import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ReceiveBatchDto {
  @IsInt()
  @Min(1)
  medicineId!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  batchNumber!: string;

  @IsInt()
  @Min(1)
  @Max(1000000)
  quantity!: number;

  // ISO date, for example 2027-06-30 or 2027-06-30T00:00:00.000Z
  @IsDateString()
  expiryDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}