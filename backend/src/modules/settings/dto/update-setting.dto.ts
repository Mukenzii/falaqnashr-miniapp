import { IsDefined, IsOptional, IsString, Length } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * `PUT /admin/settings/:key` tanasi (ADMIN_API.md §1.6).
 *
 * `value` — ixtiyoriy shakldagi JSON: butun qiymat almashadi (PATCH emas) va
 * so'zma-so'z saqlanadi; ichki shaklni backend tekshirmaydi — sxema egasi
 * admin panel (D4). `@IsDefined()` esa global `whitelist` dan himoya qiladi
 * va maydonsiz so'rovni 400 bilan to'xtatadi: aks holda u NOT NULL ustunga
 * `undefined` bo'lib borib 500 berardi.
 */
export class UpdateSettingDto {
  @ApiProperty({ description: "Kalitning to'liq yangi qiymati (JSON)" })
  @IsDefined()
  value: any;

  @ApiPropertyOptional({ description: "O'zgartirish sababi — audit jurnaliga tushadi" })
  @IsOptional()
  @IsString()
  @Length(5, 500)
  reason?: string;
}
