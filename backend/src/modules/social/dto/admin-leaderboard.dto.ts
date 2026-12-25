import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { PaginationDto } from '@common/dto';
import { AdminActorDto, AdminActorView } from '@modules/users/admin-actor';
import { LeaderboardPeriodStatus } from '../leaderboard-period.entity';
import { WinnerStatus } from '../leaderboard-winner.entity';
import { ADMIN_PERIOD_VALUES } from './leaderboard.dto';

const ADMIN_SCOPE_VALUES = ['FRIENDS', 'GLOBAL'] as const;
const PERIOD_STATUSES = Object.values(LeaderboardPeriodStatus);
const WINNER_STATUSES = Object.values(WinnerStatus);

/** `GET /admin/leaderboard-periods` filtrlari (§8.2). */
export class AdminPeriodFilterDto extends PaginationDto {
  @ApiPropertyOptional({ enum: PERIOD_STATUSES })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(PERIOD_STATUSES)
  status?: LeaderboardPeriodStatus;

  @ApiPropertyOptional({ enum: ADMIN_SCOPE_VALUES })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(ADMIN_SCOPE_VALUES)
  scope?: (typeof ADMIN_SCOPE_VALUES)[number];

  @ApiPropertyOptional({ enum: ADMIN_PERIOD_VALUES })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(ADMIN_PERIOD_VALUES)
  period?: (typeof ADMIN_PERIOD_VALUES)[number];
}

/** `GET /admin/leaderboard-periods/:id/winners` filtrlari (§8.3). */
export class AdminWinnerFilterDto extends PaginationDto {
  @ApiPropertyOptional({ enum: WINNER_STATUSES })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(WINNER_STATUSES)
  status?: WinnerStatus;

  @ApiPropertyOptional({ description: 'Faqat signalli nomzodlar' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  flagged?: boolean;
}

/** Tasdiqlash — signal bo'lsa izoh majburiy (§8.4). */
export class ApproveWinnerDto {
  @ApiPropertyOptional({ minLength: 5, maxLength: 500 })
  @IsOptional()
  @IsString()
  @Length(5, 500)
  note?: string;
}

/** Rad etish va qarorni bekor qilish — sabab majburiy (§8.4). */
export class WinnerReasonDto {
  @ApiProperty({ minLength: 5, maxLength: 500 })
  @IsString()
  @Length(5, 500)
  reason: string;
}

export class WinnerCountsDto {
  @ApiProperty() candidates: number;
  @ApiProperty() pending: number;
  @ApiProperty() approved: number;
  @ApiProperty() rejected: number;
  @ApiProperty({ description: 'Signal bor va hali `PENDING`' }) flaggedPending: number;
}

export class AdminPeriodDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ enum: ADMIN_SCOPE_VALUES }) scope: string;
  @ApiProperty({ enum: ADMIN_PERIOD_VALUES }) period: string;
  @ApiProperty({ example: '2026-09' }) periodKey: string;
  @ApiProperty() startsAt: Date;
  @ApiProperty() endsAt: Date;
  @ApiProperty() closedAt: Date;
  @ApiProperty({ enum: PERIOD_STATUSES }) status: string;
  @ApiProperty() participants: number;
  @ApiProperty({ type: [Object], description: 'Davr yopilgandagi render qilingan nusxa' })
  tiers: unknown[];
  @ApiProperty({ type: WinnerCountsDto }) counts: WinnerCountsDto;
  @ApiProperty({ nullable: true }) reviewDeadline: Date | null;
  @ApiProperty({ nullable: true }) announcedAt: Date | null;
  @ApiProperty({ type: AdminActorDto, nullable: true }) announcedBy: AdminActorView | null;
}

export class AdminWinnerDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ format: 'uuid' }) periodId: string;
  @ApiProperty({ nullable: true, description: 'Rad etilganlarsiz qayta raqamlangan o‘rin' })
  rank: number | null;
  @ApiProperty({ description: 'Muzlatilgan o‘rin' }) snapshotRank: number;
  @ApiProperty({ type: Object }) user: Record<string, unknown>;
  @ApiProperty() points: number;
  @ApiProperty() minutes: number;
  @ApiProperty({ description: 'Davrdagi faol kunlar' }) activeDays: number;
  @ApiProperty() sessions: number;
  @ApiProperty() devices: number;
  @ApiProperty({ nullable: true, description: 'Davr yopilgandagi akkaunt yoshi (kun)' })
  accountAgeDays: number | null;
  @ApiProperty({ type: [Object] }) flags: unknown[];
  @ApiProperty({ type: Object, nullable: true }) tier: unknown;
  @ApiProperty({ enum: WINNER_STATUSES }) status: string;
  @ApiProperty({ nullable: true }) reason: string | null;
  @ApiProperty({ type: AdminActorDto, nullable: true }) decidedBy: AdminActorView | null;
  @ApiProperty({ nullable: true }) decidedAt: Date | null;
}

/** `POST /admin/leaderboard-periods/:id/announce` (§8.5). */
export class AnnounceDto {
  @ApiPropertyOptional({
    default: true,
    description: 'Qolgan signalsiz `PENDING` nomzodlarni ham tasdiqlash',
  })
  @IsOptional()
  // `"no"` yoki `0` kabi qiymat jimgina `true` ga aylanib,
  // hamma nomzodni tasdiqlab yubormasin — faqat aniq mantiqiy
  // qiymat qabul qilinadi.
  @Transform(({ value }) => (value === 'false' ? false : value === 'true' ? true : value))
  @IsBoolean()
  approvePending?: boolean;
}

export class AnnounceResultDto {
  @ApiProperty({ description: "E'lon paytida tasdiqlanganlar" }) approvedNow: number;
  @ApiProperty() awardsCreated: number;
  @ApiProperty({ description: 'Bayram oynasi yozilganlar' }) notified: number;
}
