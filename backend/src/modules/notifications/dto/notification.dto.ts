import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { LocalizedText, LocalizedTextDto, LocalizedTextMax } from '@common/localization';
import { PaginationDto } from '@common/dto';
import {
  DISABLEABLE_TYPES,
  NotificationCategory,
  NotificationSubtype,
  NotificationType,
  categoryOf,
} from '../notification-type.enum';
import { Notification } from '../notification.entity';
import { MAX_DEEP_LINK } from '../deep-link';

/**
 * Matn chegaralari — `notifications` ustunlariga mos
 * (`title varchar(200)`, `eyebrow varchar(100)`).
 */
const TITLE_MAX = 200;
const EYEBROW_MAX = 100;
/** `body` — `text` ustuni; chegara maketga qarab. */
const BODY_MAX = 1000;
const META_MAX = 40;
const ACTION_LABEL_MAX = 40;
import { SegmentType } from '../segment';

/** Bildirishnoma ostidagi tugma (§3.25). */
export class NotificationActionDto {
  @ApiProperty({ example: 'Tinglash' })
  label: string;

  @ApiProperty({ example: 'falaq://book/123/listen' })
  deepLink: string;
}

/**
 * Admin: push + in-app bildirishnoma yuborish (hammaga). `title`/`body` ko'p
 * tilli — har foydalanuvchiga o'z tiliда (afzal til) yetkaziladi (fallback uz).
 */
export class BroadcastDto {
  @ApiProperty({ enum: NotificationType, example: NotificationType.PROMO })
  @IsEnum(NotificationType)
  type: NotificationType;

  @ApiProperty({ type: LocalizedTextDto, description: "Sarlavha (ko'p tilli; uz majburiy)" })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  title: LocalizedTextDto;

  @ApiProperty({ type: LocalizedTextDto, description: "Matn (ko'p tilli; uz majburiy)" })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  body: LocalizedTextDto;

  @ApiPropertyOptional({ description: "Bog'liq resurs (masalan bookId)" })
  @IsOptional()
  @IsUUID()
  refId?: string;
}

/** Bildirishnoma sozlamalari (qisman yangilash — faqat berilgan maydon qo'llanadi). */
export class UpdatePreferencesDto {
  @ApiPropertyOptional({
    description: "Global yoqish/o'chirish. false — hech qanday bildirishnoma (push+in-app)",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    enum: DISABLEABLE_TYPES,
    isArray: true,
    description:
      "O'chirilgan turlar (bo'sh — hammasi yoqiq). `SYSTEM` yo'q: ilova " +
      "yangilanishi haqidagi xabarni o'chirib bo'lmaydi (§3.25). " +
      "`NEW_BOOK` o'chirilsa, uning barcha kichik turlari ham yuborilmaydi.",
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(DISABLEABLE_TYPES as NotificationType[], { each: true })
  disabledTypes?: NotificationType[];
}

/** Bildirishnoma ko'rinishi (javob). */
export class NotificationDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: NotificationType })
  type: NotificationType;

  @ApiProperty()
  title: string;

  @ApiProperty()
  body: string;

  @ApiProperty()
  isRead: boolean;

  @ApiPropertyOptional({
    nullable: true,
    description:
      "Bog'liq **kitob** id'si. Kitobga bog'liq bo'lmagan turlarda null — " +
      'manzil `deepLink` da.',
  })
  refId: string | null;

  @ApiProperty()
  createdAt: Date;

  // ── v2 maydonlari (§3.25) ─────────────────────────────────────────
  @ApiProperty({
    enum: NotificationCategory,
    description: 'Ilovadagi tab: "Yangiliklar | Yutuqlar", qolgani "Barchasi" da',
  })
  category: NotificationCategory;

  @ApiPropertyOptional({ enum: NotificationSubtype, nullable: true })
  subtype: NotificationSubtype | null;

  @ApiPropertyOptional({ nullable: true, description: '"YANGI AUDIOKITOB"' })
  eyebrow: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Kitob muqovasi' })
  imageUrl: string | null;

  @ApiProperty({ type: [String], description: 'Chiplar: ["6 s 20 d", "16 bob"]' })
  meta: string[];

  @ApiProperty({ type: [NotificationActionDto], description: 'Tugmalar' })
  actions: NotificationActionDto[];

  @ApiPropertyOptional({ nullable: true, description: 'Bosilganda ochiladigan manzil' })
  deepLink: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'Falaq Nashr' })
  sender: string | null;

  static from(n: Notification): NotificationDto {
    const dto = new NotificationDto();
    dto.id = n.id;
    dto.type = n.type;
    dto.title = n.title;
    dto.body = n.body;
    dto.isRead = n.isRead;
    dto.refId = n.refId;
    dto.createdAt = n.createdAt;
    // Kategoriya saqlanmaydi — turdan hosila, ikki manba bir-biridan
    // ajralib ketmasin.
    // Admin aniq tanlagan bo'lsa — o'shasi, aks holda turdan.
    dto.category = n.category ?? categoryOf(n.type);
    dto.subtype = n.subtype;
    dto.eyebrow = n.eyebrow;
    dto.imageUrl = n.imageUrl;
    // Ro'yxat maydonlari `null` emas, bo'sh massiv: ilova ularni
    // shartsiz aylanib chiqadi.
    dto.meta = n.meta ?? [];
    dto.actions = n.actions ?? [];
    dto.deepLink = n.deepLink;
    dto.sender = n.sender;
    return dto;
  }
}

/** `GET /notifications/me?filter=` (§3.25). */
export enum NotificationFilter {
  UNREAD = 'unread',
  NEWS = 'news',
  ACHIEVEMENTS = 'achievements',
}

/** `GET /notifications/me` so'rov parametrlari. */
export class NotificationsQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    enum: NotificationFilter,
    description: '"O\'qilmagan · 3" va "Yangiliklar | Yutuqlar" tablari',
  })
  @IsOptional()
  @IsEnum(NotificationFilter)
  filter?: NotificationFilter;
}

/** Tugma: matn + havola (§8). */
export class SendActionDto {
  @ApiProperty({ type: LocalizedTextMax(ACTION_LABEL_MAX) })
  @ValidateNested()
  @Type(() => LocalizedTextMax(ACTION_LABEL_MAX))
  label: LocalizedText;

  // Tugmada havola **majburiy**: bo'sh havola yuqori darajada
  // "manzil yo'q" degani, tugmada esa hech qayerga olib
  // bormaydigan tugma degani.
  @ApiProperty({ example: 'falaq://book/{id}' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_DEEP_LINK)
  deepLink: string;
}

/** `POST /admin/notifications/send` — auditoriya segmenti (§8). */
export class SendSegmentDto {
  @ApiProperty({
    enum: [
      'ALL',
      'SUBSCRIBERS',
      'NON_SUBSCRIBERS',
      'TIER',
      'LANGUAGE',
      'LEVEL',
      'BOOK_READERS',
      'AUTHOR_FOLLOWERS',
    ],
  })
  @IsIn([
    'ALL',
    'SUBSCRIBERS',
    'NON_SUBSCRIBERS',
    'TIER',
    'LANGUAGE',
    'LEVEL',
    'BOOK_READERS',
    'AUTHOR_FOLLOWERS',
  ])
  type: SegmentType;

  @ApiPropertyOptional({ description: '`TIER` uchun majburiy', example: ['GOLD'] })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(['SILVER', 'GOLD'], { each: true })
  tiers?: string[];

  @ApiPropertyOptional({ description: '`LANGUAGE` uchun majburiy', example: ['uz'] })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(['uz', 'uz-Cyrl', 'ru', 'en'], { each: true })
  languages?: string[];

  @ApiPropertyOptional({ description: '`LEVEL` uchun majburiy (daraja raqami)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  minLevel?: number;

  @ApiPropertyOptional({ description: '`BOOK_READERS` uchun majburiy' })
  @IsOptional()
  @IsUUID()
  bookId?: string;

  @ApiPropertyOptional({ description: '`AUTHOR_FOLLOWERS` uchun majburiy' })
  @IsOptional()
  @IsUUID()
  authorId?: string;
}

/**
 * `POST /admin/notifications/send` (§8).
 *
 * Mavjud `POST /notifications/broadcast` **o'zgarmaydi** va
 * adminkada standart rejim bo'lib qoladi; bu — "Kengaytirilgan
 * (v2)" rejimi.
 */
export class AdminSendNotificationDto {
  @ApiProperty({ enum: NotificationType })
  @IsEnum(NotificationType)
  type: NotificationType;

  @ApiPropertyOptional({
    enum: NotificationCategory,
    description: 'Berilmasa turdan olinadi (ilovadagi tab)',
  })
  @IsOptional()
  @IsEnum(NotificationCategory)
  category?: NotificationCategory;

  @ApiPropertyOptional({
    enum: NotificationSubtype,
    description:
      "Kichik tur (D9-7). Faqat `type: NEW_BOOK` bilan: ilova noma'lum " +
      "`type` ni ikonkasiz ko'rsatadi, shuning uchun yangi kitob " +
      'xabarlarining farqi aynan shu maydonda. Masalan kuzatilayotgan ' +
      'muallifning kitobi — `AUTHOR_NEW_RELEASE` (`AUTHOR_FOLLOWERS` segmenti bilan)',
  })
  @IsOptional()
  @IsEnum(NotificationSubtype)
  subtype?: NotificationSubtype;

  // Chegaralar **ustunlarga mos**: uzunroq matn tekshiruvdan
  // o'tib ketsa, admin `200 QUEUED` olar, fon ishi esa
  // `value too long for type character varying` bilan yiqilar
  // va hech kim xabar olmasdi.
  @ApiPropertyOptional({ type: LocalizedTextMax(EYEBROW_MAX), nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalizedTextMax(EYEBROW_MAX))
  eyebrow?: LocalizedText;

  @ApiProperty({ type: LocalizedTextMax(TITLE_MAX) })
  @ValidateNested()
  @Type(() => LocalizedTextMax(TITLE_MAX))
  title: LocalizedText;

  @ApiProperty({ type: LocalizedTextMax(BODY_MAX) })
  @ValidateNested()
  @Type(() => LocalizedTextMax(BODY_MAX))
  body: LocalizedText;

  @ApiPropertyOptional({ description: 'Rasm (admin yuklagan yoki kitob muqovasi)' })
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  imageUrl?: string;

  @ApiPropertyOptional({ description: 'Kitob id — ilova shu kitobni ochadi' })
  @IsOptional()
  @IsUUID()
  refId?: string;

  @ApiPropertyOptional({ description: '`falaq:` yoki `https:` (≤ 500 belgi)' })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_DEEP_LINK)
  deepLink?: string;

  @ApiPropertyOptional({ type: [LocalizedTextMax(META_MAX)], description: '≤ 3 ta chip' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => LocalizedTextMax(META_MAX))
  meta?: LocalizedText[];

  @ApiPropertyOptional({ type: [SendActionDto], description: '≤ 2 ta tugma' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => SendActionDto)
  actions?: SendActionDto[];

  @ApiProperty({ type: SendSegmentDto })
  @ValidateNested()
  @Type(() => SendSegmentDto)
  segment: SendSegmentDto;

  @ApiProperty({ enum: ['PUSH_AND_IN_APP', 'IN_APP_ONLY'] })
  @IsIn(['PUSH_AND_IN_APP', 'IN_APP_ONLY'])
  channels: 'PUSH_AND_IN_APP' | 'IN_APP_ONLY';

  @ApiPropertyOptional({ description: "Kelajakdagi vaqt; bo'sh — darhol" })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}

/** `POST /admin/notifications/send` javobi. */
export class AdminSendResultDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: ['QUEUED', 'SCHEDULED'] })
  status: 'QUEUED' | 'SCHEDULED';

  @ApiProperty({ nullable: true, description: 'Taxminiy qabul qiluvchilar soni' })
  estimatedRecipients: number | null;

  @ApiProperty({ nullable: true })
  scheduledAt: string | null;
}
