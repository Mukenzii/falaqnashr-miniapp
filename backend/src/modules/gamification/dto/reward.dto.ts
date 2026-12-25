import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LocalizedText } from '@common/localization';

const ROAD_STATUS = ['LOCKED', 'NEXT', 'READY', 'CLAIMED', 'EXPIRED'];

class NextRewardDto {
  @ApiProperty() rewardId: string;
  @ApiProperty({ type: Object }) title: LocalizedText;
  @ApiProperty() atAcorns: number;
  @ApiProperty({ description: "Qolgan yong'oq" }) remaining: number;
  @ApiProperty({ description: '`0..1`' }) progress: number;
}

class ReadyGiftDto {
  @ApiProperty() giftId: string;
  @ApiProperty() boxCode: string;
  @ApiProperty({ type: Object }) title: LocalizedText;
  @ApiProperty({ type: Object, nullable: true, description: 'Sovg‘a ekrani sarlavhasi' })
  eyebrow: LocalizedText | null;
  @ApiProperty({ enum: ['ROAD', 'STREAK', 'GIFT_BOX', 'LEVEL_UP', 'ADMIN'] }) source: string;
}

class RoadStepDto {
  @ApiProperty() rewardId: string;
  @ApiProperty() atAcorns: number;
  @ApiProperty({ type: Object }) title: LocalizedText;
  @ApiProperty({ type: Object, nullable: true }) subtitle: LocalizedText | null;
  @ApiProperty({ enum: ROAD_STATUS }) status: string;
  @ApiPropertyOptional({ description: 'Faqat `NEXT` da' }) progress?: number;
}

class StreakRewardDto {
  @ApiProperty() rewardId: string;
  @ApiProperty() streakDays: number;
  @ApiProperty({ type: Object }) title: LocalizedText;
  @ApiProperty({ enum: ROAD_STATUS }) status: string;
  @ApiProperty({ description: 'Joriy seriya — ilovada "7 / 30 kun"' }) current: number;
}

export class InventoryItemDto {
  @ApiProperty() id: string;
  @ApiProperty({ description: '`STREAK_FREEZE`, `SUBSCRIPTION_TRIAL`, …' }) type: string;
  @ApiProperty({ type: Object }) title: LocalizedText;
  @ApiProperty({ enum: ['READY', 'CLAIMED', 'PENDING_FULFILLMENT', 'EXPIRED'] }) status: string;
  @ApiPropertyOptional({ description: 'Sanaladigan turlar uchun' }) count?: number;
  @ApiPropertyOptional({ description: 'Shu sanagacha faollashtirilishi kerak' })
  activateBefore?: Date;
}

/** `GET /me/rewards` javobi (§3.11). */
export class RewardsDto {
  @ApiProperty() acornsTotal: number;
  @ApiProperty({
    type: NextRewardDto,
    nullable: true,
    description: 'Hammasi olingan bo‘lsa `null`',
  })
  next: NextRewardDto | null;
  @ApiProperty({ type: ReadyGiftDto, isArray: true, description: 'Ochilmagan qutilar' })
  readyGifts: ReadyGiftDto[];
  @ApiProperty({ type: RoadStepDto, isArray: true }) road: RoadStepDto[];
  @ApiProperty({ type: StreakRewardDto, isArray: true }) streakRewards: StreakRewardDto[];
  @ApiProperty({ type: InventoryItemDto, isArray: true, description: '“Mening sovg‘alarim”' })
  inventory: InventoryItemDto[];
  @ApiProperty({ type: Object, isArray: true, description: 'Ilovadagi qoidalar matni' })
  rules: LocalizedText[];
}
