import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/**
 * `POST /me/rewards/:id/claim` — tana **ixtiyoriy** (§3.11).
 *
 * Manzil formasi hozircha yo'q: operator akkaunt telefoni (yoki
 * email) orqali bog'lanadi. Maydonlar keyingi versiyadagi forma
 * uchun oldindan qabul qilinadi va saqlanadi.
 */
export class ClaimRewardDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fullName?: string;

  @ApiPropertyOptional({ maxLength: 32 })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({
    example: 'UZ-SA',
    description:
      'ISO 3166-2:UZ kodi; ro‘yxat — `app-config.regions`. Kod ro‘yxatga ' +
      'qarab tekshiriladi (noma‘lum kod `400`). Nom yuborilmaydi va bu ' +
      'bosqichda saqlanmaydi — snapshot operator manzilni yetkazib berish ' +
      'navbatida tasdiqlaganda yoziladi.',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{2}-[A-Z0-9]{1,3}$/, { message: 'regionCode: `UZ-SA` ko‘rinishida' })
  regionCode?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;
}
