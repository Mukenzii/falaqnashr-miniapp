import { ApiProperty } from '@nestjs/swagger';
import { LocalizedText } from '@common/localization';

class BadgeProgressDto {
  @ApiProperty() current: number;
  @ApiProperty() target: number;
}

/**
 * `/me/badges` elementi (§3.7).
 *
 * Ilova katalogni `app-config.badges` bilan **birlashtirmaydi** —
 * element to'liq keladi, shuning uchun qulfli nishonda ham `name`
 * va `description` majburiy.
 */
export class BadgeDto {
  @ApiProperty({ example: 'STREAK_7' }) code: string;
  @ApiProperty({ type: Object }) name: LocalizedText;
  @ApiProperty({ type: Object }) description: LocalizedText;
  @ApiProperty({ nullable: true, description: 'Bir rangli SVG; ilova o‘zi bo‘yaydi' })
  iconUrl: string | null;
  @ApiProperty({
    nullable: true,
    description:
      '`iconUrl` bo‘lmaganda: book | check | flame | moon | quote | star | ' +
      'headphones | spark | trophy',
  })
  icon: string | null;
  @ApiProperty({ enum: ['GOLD', 'BLUE'] }) style: string;
  @ApiProperty({ nullable: true, description: '`null` — hali ochilmagan' })
  unlockedAt: Date | null;
  @ApiProperty({
    type: BadgeProgressDto,
    nullable: true,
    description: '`null` — progress ko‘rsatilmaydi yoki hali o‘lchab bo‘lmaydi',
  })
  progress: BadgeProgressDto | null;
  @ApiProperty({ nullable: true, description: 'Nishonga ega foydalanuvchilar ulushi' })
  rarityPercent: number | null;
  @ApiProperty() rewardAcorns: number;
}

/** `GET /me/badges` javobi (§3.7). */
export class BadgesDto {
  @ApiProperty({ description: 'Ochilgan nishonlar soni' }) unlocked: number;
  @ApiProperty({ description: 'Yashirin bo‘lmagan faollar + ochilgan yashirinlar' })
  total: number;
  @ApiProperty({ type: BadgeDto, isArray: true }) items: BadgeDto[];
}
