import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateMedicineDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  // For example: tablets, capsules, sachets, bottles
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  unit!: string;

  // When the stock in date falls below this, the dashboard flags it
  @IsOptional()
  @IsInt()
  @Min(0)
  reorderLevel?: number;
}