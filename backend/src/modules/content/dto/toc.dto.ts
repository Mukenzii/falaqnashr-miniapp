import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNumber, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';

/** Mundarija elementi (admin tahrir / javob). */
export class TocEntryDto {
  @ApiProperty({ description: 'Bob nomi' })
  @IsString()
  @MaxLength(300)
  title: string;

  @ApiProperty({ description: 'Bob boshidan toza-matn parchasi (reader topadi)' })
  @IsString()
  @MaxLength(500)
  anchor: string;

  @ApiProperty({ description: 'Bob kitobning necha foizida (0–100)', example: 12.5 })
  @IsNumber()
  @Min(0)
  @Max(100)
  percent: number;
}

/** Admin mundarijani saqlash (to'liq almashtirish). */
export class UpdateTocDto {
  @ApiProperty({ type: [TocEntryDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TocEntryDto)
  toc: TocEntryDto[];
}

/** Mundarija javobi. */
export class TocDto {
  @ApiProperty({ type: [TocEntryDto] })
  toc: TocEntryDto[];
}
