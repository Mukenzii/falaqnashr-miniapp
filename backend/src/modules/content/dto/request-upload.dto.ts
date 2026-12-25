import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { LocalizedTextDto } from '@common/localization';
import { AssetKind } from '../asset-kind.enum';

/** Presigned yuklash URL so'rovi (kontent yoki preview). */
export class RequestUploadDto {
  @ApiProperty({ enum: AssetKind, description: "CONTENT (to'liq) yoki PREVIEW (namuna)" })
  @IsEnum(AssetKind)
  kind: AssetKind;

  @ApiProperty({ description: 'Fayl MIME turi', example: 'audio/mpeg' })
  @IsString()
  mime: string;

  @ApiProperty({ description: 'Fayl hajmi, bayt', example: 31457280 })
  @IsInt()
  @Min(1)
  sizeBytes: number;

  @ApiPropertyOptional({
    description:
      "Bob/qism tartibi (audio bo'lib yuklash). Bitta faylда 0 (default). " +
      'Har bob alohida yuklanadi: order 0, 1, 2, ...',
    default: 0,
    example: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  order?: number;

  @ApiPropertyOptional({
    type: LocalizedTextDto,
    description: "Bob/qism nomi (ko'p bobli audio uchun)",
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  title?: LocalizedTextDto;
}
