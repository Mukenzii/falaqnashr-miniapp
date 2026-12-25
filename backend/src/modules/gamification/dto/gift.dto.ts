import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LocalizedText } from '@common/localization';

class GiftResultBodyDto {
  @ApiProperty({ description: '`STREAK_FREEZE`, `SUBSCRIPTION_TRIAL`, …' }) type: string;
  @ApiPropertyOptional({ description: 'Sanaladigan turlar uchun' }) count?: number;
  @ApiProperty({ type: Object, description: "Sovg'a nomi" }) title: LocalizedText;
  @ApiProperty({
    type: Object,
    nullable: true,
    description: "Quti ta'rifidagi matn; bo'lmasa sovg'aning `subtitle`i",
  })
  message: LocalizedText | null;
}

/** `POST /me/gifts/:id/open` javobi (§3.11). */
export class GiftResultDto {
  @ApiProperty() giftId: string;
  @ApiProperty({ type: GiftResultBodyDto }) result: GiftResultBodyDto;
}
