import { IsInt, IsString, MaxLength, Min, MinLength } from 'class-validator';

export class WriteOffDto {
  @IsInt()
  @Min(1)
  batchId!: number;

  // A reason is always required, so the history can explain every write-off
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  reason!: string;
}