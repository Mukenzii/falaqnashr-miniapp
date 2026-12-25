import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { LocalizedText } from '@common/localization';
import { PaginationDto } from '@common/dto';

/** Mobil API'da `scope` va `period` **faqat kichik harf** (§3.14). */
export const SCOPE_VALUES = ['friends', 'global'] as const;
export const PERIOD_VALUES = ['week', 'month', 'year'] as const;

/** Admin shartnomasida `scope`/`period` — katta harfda (§0). */
export const ADMIN_PERIOD_VALUES = ['WEEK', 'MONTH', 'YEAR'] as const;

/** `GET /leaderboards` so'rov parametrlari. */
export class LeaderboardQueryDto {
  @ApiProperty({ enum: SCOPE_VALUES })
  @Transform(({ value }) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsIn(SCOPE_VALUES)
  scope: (typeof SCOPE_VALUES)[number];

  @ApiProperty({ enum: PERIOD_VALUES })
  @Transform(({ value }) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsIn(PERIOD_VALUES)
  period: (typeof PERIOD_VALUES)[number];

  @ApiPropertyOptional({
    description: 'Davr kaliti: `2026-W42` · `2026-10` · `2026`. Berilmasa — joriy davr',
    example: '2026-W42',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}(-W\d{2}|-\d{2})?$/, { message: 'periodKey: `2026-W42`, `2026-10` yoki `2026`' })
  periodKey?: string;

  @ApiPropertyOptional({
    description: 'Qatorlar soni; berilmasa turning `topListSize` i (standart 50)',
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class LeaderboardItemDto {
  @ApiProperty({ example: 1 })
  rank: number;

  @ApiProperty({ format: 'uuid' })
  userId: string;

  @ApiProperty({
    description: 'Matn yoki anonim shablon natijasi (`{ uz: "Kitobxon #4821" }`)',
    oneOf: [{ type: 'string' }, { type: 'object' }],
  })
  displayName: string | LocalizedText;

  @ApiProperty({ example: 'MA', description: 'Anonim qatorda bo‘sh' })
  initials: string;

  @ApiProperty({ nullable: true })
  avatarUrl: string | null;

  @ApiProperty({
    nullable: true,
    example: 'UZ-SA',
    description: 'ISO 3166-2:UZ kodi; anonim qatorda `null` (Qaror Q6)',
  })
  regionCode: string | null;

  @ApiProperty({
    nullable: true,
    example: 'Samarqand',
    description: 'Joriy nom — `regions` sozlamasidan; anonim qatorda `null`',
  })
  regionName: string | null;

  @ApiProperty({ example: 312 })
  points: number;

  @ApiProperty({ nullable: true, type: Object })
  subtitle: LocalizedText | null;

  @ApiProperty()
  isMe: boolean;

  @ApiProperty({ enum: ['UP', 'SAME', 'DOWN'] })
  trend: string;
}

export class LeaderboardMeDto {
  @ApiProperty({ nullable: true, description: 'Ro‘yxatga kirmasa `null`' })
  rank: number | null;

  @ApiProperty()
  points: number;

  @ApiPropertyOptional({
    nullable: true,
    type: Object,
    description: '`null` — foydalanuvchi birinchi o‘rinda; `NONE` rejimida maydon yo‘q',
  })
  nextTarget?: unknown;
}

export class LeaderboardDto {
  @ApiProperty({ enum: SCOPE_VALUES })
  scope: string;

  @ApiProperty({ enum: PERIOD_VALUES })
  period: string;

  @ApiProperty({ example: '2026-W42' })
  periodKey: string;

  @ApiProperty()
  startsAt: Date;

  @ApiProperty({ description: 'Davr tugashi (chegara kirmaydi)' })
  endsAt: Date;

  @ApiProperty({ example: 3 })
  remainingDays: number;

  @ApiProperty({ description: 'Ro‘yxatga kirgan foydalanuvchilar soni' })
  participants: number;

  @ApiProperty({ nullable: true, type: Object })
  prizeBanner: unknown;

  @ApiProperty({ type: [LeaderboardItemDto] })
  items: LeaderboardItemDto[];

  @ApiProperty({ type: LeaderboardMeDto })
  me: LeaderboardMeDto;
}

/** `GET /admin/leaderboards/current` filtrlari (social.md §7). */
export class AdminLeaderboardQueryDto extends PaginationDto {
  @ApiProperty({ enum: ADMIN_PERIOD_VALUES, description: 'Katta harfda — admin shartnomasi' })
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(ADMIN_PERIOD_VALUES)
  period: (typeof ADMIN_PERIOD_VALUES)[number];
}

export class AdminLeaderboardItemDto {
  @ApiProperty() rank: number;
  @ApiProperty({ format: 'uuid' }) userId: string;
  @ApiProperty({ description: 'Boshqalar ko‘radigan ism' }) displayName: string | LocalizedText;
  @ApiProperty({ nullable: true, description: 'Faqat admin uchun' }) fullName: string | null;
  @ApiProperty({ nullable: true, description: 'Faqat admin uchun' }) phone: string | null;
  @ApiProperty() points: number;
  @ApiProperty({ description: 'Davrdagi valid daqiqalar' }) minutes: number;
  @ApiProperty({ enum: ['PUBLIC', 'ANONYMOUS', 'HIDDEN'] }) visibility: string;
  @ApiProperty({ type: [Object], description: 'Davrdagi anti-cheat signallari' })
  flags: unknown[];
}

/** `GET /leaderboards/prizes` so'rov parametrlari (§5.4). */
export class PrizesQueryDto {
  @ApiProperty({ enum: PERIOD_VALUES })
  @Transform(({ value }) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsIn(PERIOD_VALUES)
  period: (typeof PERIOD_VALUES)[number];

  @ApiPropertyOptional({
    enum: SCOPE_VALUES,
    description: 'Berilmasa: `week` → do‘stlar, `month`/`year` → global',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toLowerCase() : value))
  @IsIn(SCOPE_VALUES)
  scope?: (typeof SCOPE_VALUES)[number];
}

export class PrizeTierDto {
  @ApiProperty({ nullable: true }) rankFrom: number | null;
  @ApiProperty({ nullable: true }) rankTo: number | null;
  @ApiProperty({ nullable: true, description: 'Kumulyativ bosqich: 1..N o‘rindagi hammaga' })
  topN: number | null;
  @ApiProperty({ enum: ['GOLD', 'ACORNS', 'BADGE', 'BOOK', 'MEETING'] }) kind: string;
  @ApiProperty({ type: Object }) title: LocalizedText;
  @ApiProperty({ type: Object, nullable: true }) subtitle: LocalizedText | null;
}

export class PrizeTableDto {
  @ApiProperty({ enum: SCOPE_VALUES }) scope: string;
  @ApiProperty({ enum: PERIOD_VALUES }) period: string;
  @ApiProperty({ example: '2026-10' }) periodKey: string;
  @ApiProperty({ type: Object }) title: LocalizedText;
  @ApiProperty({ type: Object, nullable: true }) subtitle: LocalizedText | null;
  @ApiProperty({ type: [PrizeTierDto] }) tiers: PrizeTierDto[];
  @ApiProperty({ type: [Object], description: '`leaderboards.rules` dan' })
  rules: LocalizedText[];
  @ApiProperty({ type: Object, nullable: true }) disclaimer: LocalizedText | null;
}
