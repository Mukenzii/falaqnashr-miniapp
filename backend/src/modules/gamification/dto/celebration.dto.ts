import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString, MaxLength } from 'class-validator';
import { CelebrationDisplay, CelebrationType } from '../celebration.enum';

/** `POST /me/celebrations/ack` (§3.10). */
export class AckCelebrationsDto {
  /**
   * `@IsUUID({ each: true })` **ataylab yo'q** (mobil feedback #21).
   *
   * U bilan ro'yxatdagi bitta buzuq id butun so'rovni `400` qilardi,
   * ya'ni ilova qolgan to'g'ri hodisalarni ham ack qila olmasdi va
   * ular abadiy "ko'rsatilmagan" bo'lib qolardi. Shartnoma:
   * to'g'rilari tasdiqlanadi, noto'g'rilari e'tiborsiz qoladi —
   * filtr servisda (`CelebrationsService.ack`).
   *
   * Uzunlik chegarasi qoladi: UUID 36 belgi, bundan uzun qiymat
   * hech qachon mos kelmaydi.
   */
  @ApiProperty({ type: [String], format: 'uuid', maxItems: 100 })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  ids: string[];
}

export class CelebrationDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: CelebrationType })
  type: CelebrationType;

  @ApiProperty({ enum: CelebrationDisplay })
  display: CelebrationDisplay;

  @ApiProperty({ description: 'Tur bo‘yicha maydonlar — §3.10 jadvali' })
  payload: Record<string, unknown>;

  @ApiProperty({ description: "MODAL'lar ketma-ketligi; kichikdan kattaga" })
  priority: number;

  @ApiProperty()
  createdAt: Date;
}
