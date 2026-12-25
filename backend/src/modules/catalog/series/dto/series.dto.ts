import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsObject, IsOptional, ValidateNested } from 'class-validator';
import { LocalizedText, LocalizedTextMax } from '@common/localization';

const NAME_MAX = 80;
const DESCRIPTION_MAX = 500;

/** `@ValidateNested()` o'zi massivni ham qabul qiladi — `@IsObject()` shart. */
export class CreateSeriesDto {
  @ApiProperty({ type: LocalizedTextMax(NAME_MAX) })
  @IsObject()
  @ValidateNested()
  @Type(() => LocalizedTextMax(NAME_MAX))
  name: LocalizedText;

  @ApiPropertyOptional({ type: LocalizedTextMax(DESCRIPTION_MAX), nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => LocalizedTextMax(DESCRIPTION_MAX))
  description?: LocalizedText | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateSeriesDto extends PartialType(CreateSeriesDto) {}

/** Swagger uchun javob shakli (content.md §8). */
export class SeriesDto {
  @ApiProperty() id: string;
  @ApiProperty({ type: Object }) name: LocalizedText;
  @ApiProperty({ type: Object, nullable: true }) description: LocalizedText | null;
  @ApiProperty() isActive: boolean;
  @ApiProperty({ description: "Turkumdagi kitoblar soni (o'chirilmaganlar)" })
  bookCount: number;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;
}
