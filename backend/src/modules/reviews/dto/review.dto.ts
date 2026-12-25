import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { LocalizedText, LocalizedTextDto } from '@common/localization';
import { PaginationDto } from '@common/dto';
import { Review } from '../review.entity';
import { ReviewAutoFlag, ReviewStatus } from '../review-status.enum';
import { ReviewSort } from '../review-sort.enum';

/** Sharh yuborish/yangilash (har kitobga bitta — upsert). */
export class UpsertReviewDto {
  @ApiProperty({ description: 'Reyting 1–5', example: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @ApiPropertyOptional({ description: 'Sharh matni' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  text?: string;
}

/** Admin: sharhga javob berish/yangilash. */
export class ReplyReviewDto {
  @ApiProperty({ description: 'Javob matni', example: 'Fikringiz uchun rahmat!' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  text: string;
}

/** Sharhga admin javobi (ommaviy ko'rinadi). */
export class ReviewReplyDto {
  @ApiProperty({ description: 'Javob matni' })
  text: string;

  @ApiProperty({ description: "Javob bergan admin ismi (yo'q bo'lsa null)", nullable: true })
  authorName: string | null;

  @ApiProperty({ description: 'Javob vaqti' })
  createdAt: Date;

  static from(review: Review): ReviewReplyDto | null {
    if (!review.adminReply || !review.adminReplyAt) {
      return null;
    }
    const dto = new ReviewReplyDto();
    dto.text = review.adminReply;
    dto.authorName = review.adminReplyBy?.fullName ?? null;
    dto.createdAt = review.adminReplyAt;
    return dto;
  }
}

/** Sharh ko'rinishi (javob) — foydalanuvchi ismi va admin javobi bilan. */
export class ReviewDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  bookId: string;

  @ApiPropertyOptional({ type: LocalizedTextDto, nullable: true, description: 'Kitob nomi' })
  bookTitle: LocalizedText | null;

  @ApiProperty({ description: "Foydalanuvchi ismi (yo'q bo'lsa null)" })
  userName: string | null;

  @ApiProperty({ example: 5 })
  rating: number;

  @ApiPropertyOptional()
  text: string | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty({ description: 'Bu mening sharhimmi?', example: true })
  isMyReview: boolean;

  @ApiPropertyOptional({ type: ReviewReplyDto, nullable: true, description: 'Admin javobi' })
  adminReply: ReviewReplyDto | null;

  /**
   * Moderatsiya holati — **faqat o'z sharhida** (§3.24).
   *
   * Begona sharhning holati `null`: u ro'yxatga tushgan bo'lsa
   * demak ko'rinadi, holati esa foydalanuvchiga kerak emas.
   */
  @ApiPropertyOptional({ enum: ReviewStatus, nullable: true })
  status: ReviewStatus | null;

  /**
   * Rad etish sababi — **faqat o'z sharhida** (B5.2, 2026-11-05).
   *
   * Muallif nega rad etilganini bilmasa, sharhni tuzatib qayta
   * yuborolmaydi — shuning uchun matn unga ko'rsatiladi.
   * **Diqqat:** admin yozgan sabab foydalanuvchiga ko'rinadi
   * (`ADMIN_PANEL.md` da ham shunday yozilgan).
   *
   * `APPROVED` sharhda `null`: tasdiqlangandan keyin sabab
   * tozalanadi (`reviews.service.ts`).
   */
  @ApiPropertyOptional({ type: String, nullable: true })
  moderationReason: string | null;

  static from(review: Review, currentUserId?: string): ReviewDto {
    const dto = new ReviewDto();
    dto.id = review.id;
    dto.bookId = review.bookId;
    dto.bookTitle = review.book?.title ?? null;
    dto.userName = review.user?.fullName ?? null;
    dto.rating = review.rating;
    dto.text = review.text;
    dto.createdAt = review.createdAt;
    dto.isMyReview = currentUserId ? review.userId === currentUserId : false;
    dto.adminReply = ReviewReplyDto.from(review);
    dto.status = dto.isMyReview ? review.status : null;
    dto.moderationReason = dto.isMyReview ? (review.moderationReason ?? null) : null;
    return dto;
  }
}

/** Moderatsiya qarorini qabul qilgan admin. */
export class ModeratedByDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ nullable: true })
  fullName: string | null;
}

/**
 * Adminka ro'yxatidagi sharh (`moderation.md` §4.1).
 *
 * Ommaviy `ReviewDto` dan ajratilgan: `userId` va moderatsiya
 * maydonlari faqat panelga kerak va ommaviy javobga chiqmasligi
 * kerak.
 */
export class AdminReviewDto extends ReviewDto {
  @ApiProperty({ description: 'Panel foydalanuvchi kartasiga havola qiladi' })
  userId: string;

  @ApiProperty({ enum: ReviewStatus })
  declare status: ReviewStatus;

  @ApiProperty({
    nullable: true,
    description:
      "Yashirish sababi yoki tasdiq izohi. **Muallifga ko'rinadi** " +
      "(`GET /books/:id/reviews` da o'z sharhi bilan birga qaytadi) — " +
      "ichki yozuv emas, foydalanuvchi o'qiydigan matn.",
  })
  declare moderationReason: string | null;

  @ApiProperty({ nullable: true })
  moderatedAt: Date | null;

  @ApiPropertyOptional({ type: ModeratedByDto, nullable: true })
  moderatedBy: ModeratedByDto | null;

  @ApiProperty({ enum: ReviewAutoFlag, isArray: true })
  autoFlags: ReviewAutoFlag[];

  /** Shu so'rovda +15 yong'oq berildimi (faqat moderatsiya javobida). */
  @ApiPropertyOptional()
  rewardGranted?: boolean;

  static fromAdmin(review: Review, rewardGranted?: boolean): AdminReviewDto {
    const dto = Object.assign(new AdminReviewDto(), ReviewDto.from(review));
    dto.userId = review.userId;
    dto.status = review.status;
    dto.moderationReason = review.moderationReason;
    dto.moderatedAt = review.moderatedAt;
    dto.moderatedBy = review.moderatedBy
      ? { id: review.moderatedBy.id, fullName: review.moderatedBy.fullName ?? null }
      : null;
    dto.autoFlags = review.autoFlags ?? [];
    if (rewardGranted !== undefined) dto.rewardGranted = rewardGranted;
    return dto;
  }
}

/** `PATCH /admin/reviews/:id/moderation` (§4.2). */
export class ModerateReviewDto {
  @ApiProperty({ enum: [ReviewStatus.APPROVED, ReviewStatus.REJECTED] })
  @IsEnum(ReviewStatus)
  status: ReviewStatus;

  @ApiPropertyOptional({
    description: '`REJECTED` da majburiy (5–500), `APPROVED` da ixtiyoriy izoh',
  })
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason?: string;
}

/** `GET /reviews` — adminka filtri. */
export class AdminReviewFilterDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Kitob bo‘yicha' })
  @IsOptional()
  // `IsString` yetmasdi: uuid bo'lmagan qiymat ustunga yetib
  // borib Postgres xatosiga (`22P02`) va `500` ga aylanardi.
  @IsUUID()
  bookId?: string;

  @ApiPropertyOptional({ enum: ReviewStatus })
  @IsOptional()
  @IsEnum(ReviewStatus)
  status?: ReviewStatus;
}

/**
 * `GET /books/:id/reviews/summary` (§3.24) — sharhlar ekranining
 * sarlavhasi va yulduzlar taqsimoti.
 *
 * `ratingCount` va `reviewCount` ataylab farqlanadi: baho matnsiz ham
 * qo'yiladi (`V2RateBook` — faqat yulduz), shuning uchun "128 ta baho"
 * va "96 sharh" bir xil son emas.
 */
export class ReviewSummaryDto {
  @ApiProperty({ description: "O'rtacha baho (0–5)", example: 4.76 })
  avgRating: number;

  @ApiProperty({ description: 'Baholar soni (matnli ham, matnsiz ham)', example: 128 })
  ratingCount: number;

  @ApiProperty({ description: 'Matn yozilgan sharhlar soni', example: 96 })
  reviewCount: number;

  @ApiProperty({
    description:
      'Yulduzlar taqsimoti — **foizda** (dizayndagi bar kengligi). ' +
      "Yaxlitlash tufayli yig'indi 100 dan bir-ikki birlik farq qilishi mumkin.",
    example: { '5': 61, '4': 24, '3': 9, '2': 3, '1': 2 },
  })
  distribution: Record<string, number>;
}

/**
 * `GET /books/:id/reviews` so'rov parametrlari (§3.24).
 *
 * `rating` berilganda "o'z sharhim 1-sahifada" qoidasi
 * **qo'llanmaydi**: 3 yulduzli o'z sharhini "faqat 5 yulduzlilar"
 * ro'yxatiga qo'shib qo'yish filtrni yolg'onga chiqarardi.
 */
export class ReviewsQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    enum: ReviewSort,
    description: 'Saralash. `helpful` hozir yo\'q — "Foydali" bandi bilan qo\'shiladi',
  })
  @IsOptional()
  @IsEnum(ReviewSort)
  sort?: ReviewSort;

  @ApiPropertyOptional({ description: 'Yulduz bo‘yicha filtr', minimum: 1, maximum: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;
}
