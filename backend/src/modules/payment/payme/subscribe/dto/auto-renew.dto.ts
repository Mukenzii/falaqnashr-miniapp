import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsUUID } from 'class-validator';
import { parseQueryBool } from '@common/dto/query-bool';

/**
 * Avtomatik yangilashni yoqish/o'chirish.
 *
 * O'chirish uchun `POST /subscriptions/cancel` ham ishlaydi (eski
 * shartnoma) — bu endpoint karta tanlash imkonini qo'shadi.
 */
export class SetAutoRenewDto {
  @ApiProperty({ description: 'Yoqilsinmi' })
  // **Xom qiymatdan o'qiladi** — `payme-pay.dto.ts` dagi
  // `autoRenew` bilan bir xil sabab: `enableImplicitConversion`
  // tufayli `"false"` → `Boolean("false")` → `true`, ya'ni
  // avtomatik yangilashni **o'chirmoqchi** bo'lgan klient uni
  // yoqib qo'yardi. Tanimagan qiymat `undefined` bo'ladi va
  // `@IsBoolean()` uni rad etadi (400) — jimgina `true` dan
  // ko'ra to'g'ri.
  @Transform(({ obj }) => parseQueryBool((obj as Record<string, unknown>).enabled))
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Pul yechiladigan karta. Berilmasa standart karta olinadi.',
  })
  @IsOptional()
  @IsUUID()
  cardId?: string;
}
