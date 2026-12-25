import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Gender } from '../survey/gender.enum';

/**
 * `POST /users/me/survey` (B12). Hamma maydon ixtiyoriy: bo'sh
 * tana — "o'tkazib yuborish", so'rovnoma qayta ko'rsatilmaydi.
 * `null` — "javob bermadi" (yo'q maydon bilan bir xil, saqlangan
 * javobni o'chirmaydi).
 */
export class SubmitSurveyDto {
  @ApiPropertyOptional({
    description: "Tug'ilgan yil (to'liq sana so'ralmaydi). 5–100 yosh oralig'ida, aks holda `400`",
    example: 1998,
  })
  @IsOptional()
  @IsInt()
  birthYear?: number | null;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender | null;

  @ApiPropertyOptional({
    description:
      'Viloyat/shahar — `app-config.regions` kodi (profildagi `regionCode` bilan bir xil)',
    example: 'UZ-TK',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}-[A-Z0-9]{1,3}$/, { message: 'regionCode: `UZ-SA` ko‘rinishida' })
  regionCode?: string | null;

  @ApiPropertyOptional({
    description: '"Qayerdan eshitdingiz?" — `app-config.survey.heardFromOptions[].code`',
    example: 'instagram',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  heardFrom?: string | null;
}
