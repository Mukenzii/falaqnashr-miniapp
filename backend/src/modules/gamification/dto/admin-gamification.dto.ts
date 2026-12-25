import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { parseQueryBool } from '@common/dto/query-bool';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  NotEquals,
  ValidateNested,
  registerDecorator,
} from 'class-validator';
import { LocalizedText } from '@common/localization';
import { PaginationDto } from '@common/dto';
import { AdminActorDto, AdminActorView } from '@modules/users/admin-actor';
import { FlagView, FlagViewDto } from '../anti-cheat-flags';
import { SessionReviewStatus } from '../session-review.enum';

/** Qo'lda tuzatishning yuqori chegarasi (moderation.md §2.3). */
const MAX_ADJUST = 100_000;

export class AdjustAcornsDto {
  @ApiProperty({
    minimum: -MAX_ADJUST,
    maximum: MAX_ADJUST,
    description: 'Musbat — qo‘shish, manfiy — ayirish. Nol bo‘lmaydi',
  })
  @IsInt()
  @Min(-MAX_ADJUST)
  @Max(MAX_ADJUST)
  @NotEquals(0)
  amount: number;

  @ApiProperty({
    minLength: 5,
    maxLength: 500,
    description: 'Majburiy — ledger va auditga yoziladi',
  })
  @IsString()
  @IsNotEmpty()
  @Length(5, 500)
  reason: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Foydalanuvchiga bildirishnoma yuborilsinmi',
  })
  @IsOptional()
  @IsBoolean()
  notifyUser?: boolean;

  @ApiProperty({
    description: 'Takroriy bosishdan himoya: `ADMIN:{requestId}` ledger kaliti',
    example: '2b4e6c0a-9d1f-4e7a-8c3b-5f2d1a0e9b77',
  })
  @IsUUID()
  requestId: string;
}

export class AdminLedgerFilterDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ description: 'Bitta qoida kodi bo‘yicha filtr' })
  @IsOptional()
  @IsString()
  ruleCode?: string;
}

class LedgerAdminDto {
  @ApiProperty() id: string;
  @ApiProperty({ type: String, nullable: true }) fullName: string | null;
}

export class LedgerEntryDto {
  @ApiProperty() id: string;
  @ApiProperty({ example: 'ADMIN_ADJUSTMENT' }) ruleCode: string;
  @ApiProperty() amount: number;
  @ApiProperty({ example: '2026-10-19' }) dayKey: string;
  @ApiProperty() countsForLeaderboard: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Sessiya bekor qilinganda — asl yozuv',
  })
  reversesId: string | null;
  @ApiProperty({ type: LedgerAdminDto, nullable: true, description: 'Qo‘lda tuzatishda' })
  admin: LedgerAdminDto | null;
  @ApiProperty({ type: String, nullable: true }) reason: string | null;
  @ApiProperty() createdAt: Date;
}

export class AdjustResultDto {
  @ApiProperty({ type: LedgerEntryDto }) entry: LedgerEntryDto;
  @ApiProperty({ description: 'Tuzatishdan keyingi balans' }) acornsTotal: number;
}

class AdminUserBriefDto {
  @ApiProperty() id: string;
  @ApiProperty({ type: String, nullable: true }) fullName: string | null;
  @ApiProperty({ type: String, nullable: true }) phone: string | null;
  @ApiProperty({ type: String, nullable: true }) email: string | null;
}

class AdminBadgeDto {
  @ApiProperty() code: string;
  @ApiProperty({ type: Object }) name: LocalizedText;
  @ApiProperty({ type: String, nullable: true }) iconUrl: string | null;
  @ApiProperty() target: number;
  @ApiProperty({ type: Number, nullable: true, description: '`null` — hali o‘lchab bo‘lmaydi' })
  progressCurrent: number | null;
  @ApiProperty({ type: String, nullable: true }) unlockedAt: Date | null;
  @ApiProperty({
    type: String,
    nullable: true,
    enum: ['RULE', 'ADMIN', 'PRIZE'],
    description: 'Qanday berilgan; yopiq nishonda `null`',
  })
  source: 'RULE' | 'ADMIN' | 'PRIZE' | null;
  @ApiProperty({ description: '`totals.badgesTotal` ga ochilmaguncha kirmaydi' })
  isHidden: boolean;
}

/** `leaderboardRanks[]` — joriy davrlardagi o‘rin (§2.1). */
class AdminLeaderboardRankDto {
  @ApiProperty({ enum: ['GLOBAL', 'FRIENDS'] }) scope: string;
  @ApiProperty({ enum: ['WEEK', 'MONTH', 'YEAR'] }) period: string;
  @ApiProperty({ description: 'Masalan `2026-W43`' }) periodKey: string;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: '`null` — ro‘yxatga kirmaydi (chetlatilgan, `HIDDEN`, daqiqasi kam)',
  })
  rank: number | null;
  @ApiProperty() points: number;
}

/** `antiCheat` — operator navbatidagi sessiyalar soni (§2.1). */
class AdminAntiCheatCasesDto {
  @ApiProperty() openCases: number;
  @ApiProperty() confirmedCases: number;
}

/** `GET /admin/users/:id/gamification` (moderation.md §2.1). */
export class AdminGamificationDto {
  @ApiProperty() userId: string;
  @ApiProperty({ type: AdminUserBriefDto }) user: AdminUserBriefDto;
  @ApiProperty({ type: Object }) acorns: Record<string, number>;
  @ApiProperty({ type: Object }) level: Record<string, unknown>;
  @ApiProperty({ type: Object }) streak: Record<string, unknown>;
  @ApiProperty({ type: Object }) goal: Record<string, unknown>;
  @ApiProperty({ type: Object }) totals: Record<string, number>;
  @ApiProperty({ type: AdminBadgeDto, isArray: true }) badges: AdminBadgeDto[];
  @ApiProperty({ type: AdminLeaderboardRankDto, isArray: true })
  leaderboardRanks: AdminLeaderboardRankDto[];
  @ApiProperty({ type: Object, nullable: true, description: '6-bosqichda (reytinglar)' })
  leaderboardBan: Record<string, unknown> | null;
  @ApiProperty({
    type: Object,
    nullable: true,
    description: 'Anti-cheat kuzatuvi — keyingi bandda',
  })
  watch: Record<string, unknown> | null;
  @ApiProperty({ type: AdminAntiCheatCasesDto }) antiCheat: AdminAntiCheatCasesDto;
  @ApiProperty({ type: String, nullable: true, description: 'Birinchi faollik kuni' })
  startedAt: string | null;
}

/** `POST /admin/activity/sessions/:id/revoke` (moderation.md §3). */
/** Reytingdan chetlatish — `revoke` bilan birga (§3.4). */
export class SessionBanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  global?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  friends?: boolean;

  // `IsDateString` emas: u `2026-02-31` ni ham qabul qiladi va
  // qiymat `date` ustuniga yetib borib `500` berardi. Xuddi
  // `LeaderboardBanDto` dagi kabi qat'iy tekshiruv.
  @ApiPropertyOptional({ nullable: true, description: 'Muddatsiz — `null`' })
  @IsOptional()
  @IsDateOnly()
  until?: string;
}

export class RevokeSessionDto {
  @ApiProperty({ minLength: 5, maxLength: 500, description: 'Majburiy — ledger va auditga' })
  @IsString()
  @IsNotEmpty()
  @Length(5, 500)
  reason: string;

  @ApiPropertyOptional({
    type: () => SessionBanDto,
    description: 'Bir harakatda reytingdan ham chetlatish (§3.4)',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => SessionBanDto)
  leaderboardBan?: SessionBanDto;

  @ApiPropertyOptional({ description: 'Foydalanuvchini kuzatuvga olish (§2.8)' })
  @IsOptional()
  @IsBoolean()
  watchUser?: boolean;
}

export class SetStreakDto {
  @ApiProperty({ minimum: 0, maximum: 3650 })
  @IsInt()
  @Min(0)
  @Max(3650)
  current: number;

  @ApiProperty({ minLength: 5, maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @Length(5, 500)
  reason: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  notifyUser?: boolean;
}

export class GrantFreezesDto {
  @ApiProperty({ minimum: 1, maximum: 10 })
  @IsInt()
  @Min(1)
  @Max(10)
  count: number;

  @ApiProperty({ minLength: 5, maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @Length(5, 500)
  reason: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  notifyUser?: boolean;
}

export class SetBadgeDto {
  @ApiProperty({ description: '`true` — berish, `false` — olib qo‘yish' })
  @IsBoolean()
  unlocked: boolean;

  @ApiProperty({ minLength: 5, maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @Length(5, 500)
  reason: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  notifyUser?: boolean;
}

export class SetWatchDto {
  @ApiProperty({ description: '`true` — kuzatuvga olish' })
  @IsBoolean()
  watched: boolean;

  @ApiProperty({ minLength: 5, maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @Length(5, 500)
  reason: string;
}

/**
 * `PUT /admin/users/:id/leaderboard-ban` (moderation.md §2.4).
 *
 * `global` va `friends` **alohida**; ikkalasi `false` bo'lsa
 * cheklov olinadi (javob `null`), lekin sabab baribir majburiy —
 * audit zanjiri uzilmasin.
 */
export class LeaderboardBanDto {
  @ApiProperty({ description: 'Global reytingdan chetlatish' })
  @IsBoolean()
  global: boolean;

  @ApiProperty({ description: "Do'stlar reytingidan chetlatish" })
  @IsBoolean()
  friends: boolean;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '2026-11-30',
    description: "`YYYY-MM-DD` — shu o'qish kuni oxirigacha; `null` — muddatsiz",
  })
  @IsOptional()
  // Shakl **va** haqiqiylik: `2026-02-31` shaklan to'g'ri, lekin
  // `date` ustuniga yozilganda Postgres xato beradi va operator
  // 400 o'rniga 500 ko'rardi.
  @IsDateOnly()
  until?: string | null;

  @ApiProperty({ minLength: 5, maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @Length(5, 500)
  reason: string;
}

/** §2.4 javobi; cheklov yo'q bo'lsa butun obyekt `null`. */
export class LeaderboardBanViewDto {
  @ApiProperty() global: boolean;
  @ApiProperty() friends: boolean;
  @ApiProperty({ type: String, nullable: true }) until: string | null;
  @ApiProperty({ type: String, nullable: true }) reason: string | null;
  @ApiProperty() bannedAt: Date;
  @ApiProperty({ type: AdminActorDto, nullable: true }) bannedBy: AdminActorView | null;
}

/** §2.5 va §2.6 javobi. */
export class AdminStreakDto {
  @ApiProperty() current: number;
  @ApiProperty() best: number;
  @ApiProperty() freezesAvailable: number;
  @ApiProperty() freezesMax: number;
  @ApiProperty({ type: String, nullable: true }) lastDayKey: string | null;
}

/** §2.7 javobi. */
export class AdminBadgeStateDto {
  @ApiProperty() code: string;
  @ApiProperty({ type: String, nullable: true }) unlockedAt: Date | null;
  @ApiProperty({ type: String, nullable: true, enum: ['RULE', 'ADMIN'] }) source: string | null;
}

/** `YYYY-MM-DD` va **mavjud** sana (`2026-02-31` rad etiladi). */
function IsDateOnly() {
  return function (target: object, propertyName: string) {
    registerDecorator({
      name: 'isDateOnly',
      target: target.constructor,
      propertyName,
      options: { message: 'until: mavjud `YYYY-MM-DD` sanasi bo‘lishi kerak' },
      validator: {
        validate(value: unknown): boolean {
          if (value === null || value === undefined) return true;
          if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
          // `Date` oyni "aylantiradi" (31-fevral → 3-mart), shuning
          // uchun natija qayta satrga o'girilib solishtiriladi.
          const parsed = new Date(`${value}T00:00:00.000Z`);
          return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
        },
      },
    });
  };
}

/** `GET /admin/activity/sessions` filtri (`moderation.md` §3.1). */
export class AdminSessionFilterDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Foydalanuvchi kartasi — barcha sessiyalari' })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional({ description: 'Faqat bayroqlilar (anti-cheat sahifasi doim yuboradi)' })
  @IsOptional()
  // `obj[key]`, `value` emas — sababi `parseQueryBool` da.
  @Transform(({ obj, key }) => parseQueryBool(obj[key]))
  @IsBoolean()
  flagged?: boolean;

  @ApiPropertyOptional({ enum: SessionReviewStatus })
  @IsOptional()
  @IsEnum(SessionReviewStatus)
  reviewStatus?: SessionReviewStatus;

  @ApiPropertyOptional({ description: 'Bitta bayroq kodi (§3.7)' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  flag?: string;

  @ApiPropertyOptional({ enum: ['EBOOK', 'AUDIO'] })
  @IsOptional()
  @IsIn(['EBOOK', 'AUDIO'])
  format?: 'EBOOK' | 'AUDIO';

  @ApiPropertyOptional({ example: '2026-10-01' })
  @IsOptional()
  @IsDateOnly()
  dateFrom?: string;

  @ApiPropertyOptional({ example: '2026-10-31' })
  @IsOptional()
  @IsDateOnly()
  dateTo?: string;

  // `search` — `PaginationDto` dan meros (ism yoki telefon).
}

/** "Normal deb belgilash" (§3.3). */
export class DismissSessionDto {
  @ApiProperty({ minLength: 5, maxLength: 500 })
  @IsString()
  @IsNotEmpty()
  @Length(5, 500)
  reason: string;
}

/** Sessiya oralig'i (§3.2). */
export class SessionHeartbeatDto {
  @ApiProperty() seq: number;
  @ApiProperty() from: Date;
  @ApiProperty() to: Date;
  @ApiProperty() rawSeconds: number;
  @ApiProperty() acceptedSeconds: number;
  @ApiProperty({ nullable: true }) pageTurns: number | null;
  @ApiProperty({ nullable: true }) fastPageTurns: number | null;
  @ApiProperty({ nullable: true }) playingSeconds: number | null;
  @ApiProperty({ nullable: true }) playbackRate: number | null;
  @ApiProperty({ nullable: true }) foreground: boolean | null;
  @ApiProperty({ nullable: true }) rejectReason: string | null;
}

/** Anti-cheat ro'yxatidagi sessiya (§3.1). */
export class AdminSessionDto {
  @ApiProperty() id: string;
  @ApiProperty({ type: AdminUserBriefDto }) user: AdminUserBriefDto;
  @ApiProperty({ nullable: true }) book: { id: string; title: LocalizedText } | null;
  @ApiProperty({ enum: ['EBOOK', 'AUDIO'] }) format: string;
  @ApiProperty({ nullable: true }) deviceId: string | null;
  @ApiProperty() startedAt: Date;
  @ApiProperty({ nullable: true }) endedAt: Date | null;
  @ApiProperty() rawSeconds: number;
  @ApiProperty() acceptedSeconds: number;
  @ApiProperty() pagesValid: number;
  @ApiProperty() acornsEarned: number;
  @ApiProperty({ type: [FlagViewDto] }) flags: FlagView[];
  @ApiProperty({ enum: SessionReviewStatus, nullable: true })
  reviewStatus: SessionReviewStatus | null;
  @ApiProperty({ nullable: true }) reviewReason: string | null;
  @ApiProperty({ nullable: true }) reviewedAt: Date | null;
  @ApiProperty({ type: AdminActorDto, nullable: true }) reviewedBy: AdminActorView | null;
  @ApiProperty() acornsRevoked: number;

  @ApiPropertyOptional({ type: [SessionHeartbeatDto], description: 'Faqat tafsilotda (§3.2)' })
  heartbeats?: SessionHeartbeatDto[];
}

/** `POST /admin/activity/sessions/:id/revoke` javobi (§3.4). */
export class RevokeSessionResultDto {
  @ApiProperty({ type: AdminSessionDto }) session: AdminSessionDto;
  @ApiProperty({ description: "Haqiqatan qaytarib olingan yong'oq" })
  acornsRevoked: number;
}

/** `GET /admin/anti-cheat/users` filtri (§3.5). */
export class AntiCheatUsersFilterDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Faqat kuzatuvdagilar' })
  @IsOptional()
  // `obj[key]`, `value` emas — sababi `parseQueryBool` da.
  @Transform(({ obj, key }) => parseQueryBool(obj[key]))
  @IsBoolean()
  watched?: boolean;

  @ApiPropertyOptional({ description: 'Faqat ochiq holati borlar (panel standarti)' })
  @IsOptional()
  // `obj[key]`, `value` emas — sababi `parseQueryBool` da.
  @Transform(({ obj, key }) => parseQueryBool(obj[key]))
  @IsBoolean()
  hasOpen?: boolean;
}

/** Anti-cheat ro'yxatidagi foydalanuvchi (§3.5). */
export class AntiCheatUserDto {
  @ApiProperty({ type: AdminUserBriefDto }) user: AdminUserBriefDto;
  @ApiProperty() openCases: number;
  @ApiProperty() confirmedCases: number;
  @ApiProperty() dismissedCases: number;
  @ApiProperty({ nullable: true }) lastFlaggedAt: Date | null;
  @ApiProperty({ type: [FlagViewDto], description: 'Eng ko‘p uchragan uchta bayroq' })
  topFlags: FlagView[];
  @ApiProperty() acornsTotal: number;
  @ApiProperty() watched: boolean;
  @ApiProperty() leaderboardBanned: boolean;
}

/** `GET /admin/anti-cheat/summary` (§3.6). */
export class AntiCheatSummaryDto {
  @ApiProperty() openCases: number;
  @ApiProperty() flaggedLast24h: number;
  @ApiProperty() confirmedLast30d: number;
  @ApiProperty() acornsRevokedLast30d: number;
  @ApiProperty() watchedUsers: number;
}
