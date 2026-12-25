import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';
import { LocalizedText } from '@common/localization';

/** `GET /me/leaderboard-awards?status=unclaimed` (§3.15). */
export class AwardQueryDto {
  @ApiPropertyOptional({ enum: ['unclaimed'], description: 'Faqat olinmaganlar' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsIn(['unclaimed'])
  status?: string;
}

export class AwardRewardDto {
  @ApiProperty({ enum: ['GOLD', 'ACORNS', 'BADGE', 'BOOK', 'MEETING'] }) kind: string;
  @ApiProperty({ type: Object }) title: LocalizedText;
  @ApiProperty({ type: Object, nullable: true }) subtitle: LocalizedText | null;
}

export class AwardDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ enum: ['friends', 'global'] }) scope: string;
  @ApiProperty({ enum: ['week', 'month', 'year'] }) period: string;
  @ApiProperty({ example: '2026-10' }) periodKey: string;
  @ApiProperty() rank: number;
  @ApiProperty() points: number;
  @ApiProperty() participants: number;
  @ApiProperty({ enum: ['PENDING_CLAIM', 'CLAIMED'] }) status: string;
  @ApiProperty({ type: [AwardRewardDto] }) rewards: AwardRewardDto[];
}

export class ClaimResultDto {
  @ApiProperty({ enum: ['CLAIMED'] }) status: string;
  @ApiProperty({
    type: Object,
    nullable: true,
    description: 'Obuna berilgan bo‘lsa — tarif va yangi muddat',
  })
  subscription: Record<string, unknown> | null;
}
