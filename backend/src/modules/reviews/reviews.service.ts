import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOptionsRelations, In, Not, Repository } from 'typeorm';
import { PaginatedResult } from '@common/dto';
import { localize } from '@common/localization';
import { AuditService } from '@modules/audit/audit.service';
import { Book } from '@modules/catalog/books/book.entity';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { AcornLedgerService } from '@modules/gamification/acorn-ledger.service';
import { CelebrationType } from '@modules/gamification/celebration.enum';
import { CelebrationsService } from '@modules/gamification/celebrations.service';
import { toDayKey } from '@modules/gamification/day-key';
import { LibraryService } from '@modules/library/library.service';
import { NotificationTemplateService } from '@modules/notifications/notification-template.service';
import { Review } from './review.entity';
import { ReviewStatus } from './review-status.enum';
import { ReviewSettingsService } from './review-settings.service';
import { reviewOrder } from './review-sort.enum';
import { autoReason, screenReview, visibleStatuses } from './review-moderation';
import {
  AdminReviewDto,
  AdminReviewFilterDto,
  ModerateReviewDto,
  ReplyReviewDto,
  ReviewDto,
  ReviewSummaryDto,
  ReviewsQueryDto,
  UpsertReviewDto,
} from './dto/review.dto';

/** Sharh ko'rinishi uchun kerakli bog'lanishlar (foydalanuvchi, kitob, javob bergan admin). */
const REVIEW_RELATIONS: FindOptionsRelations<Review> = {
  user: true,
  book: true,
  adminReplyBy: true,
};

/** Adminka ro'yxati qo'shimcha qaror egasini ham ko'rsatadi. */
const ADMIN_REVIEW_RELATIONS: FindOptionsRelations<Review> = {
  ...REVIEW_RELATIONS,
  moderatedBy: true,
};

@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);

  constructor(
    @InjectRepository(Review)
    private readonly repo: Repository<Review>,
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    private readonly library: LibraryService,
    private readonly reviewSettings: ReviewSettingsService,
    private readonly ledger: AcornLedgerService,
    private readonly celebrations: CelebrationsService,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    private readonly templates: NotificationTemplateService,
  ) {}

  /**
   * Kitob sharhlari (ommaviy, sahifalangan, yangi birinchi).
   *
   * **Foydalanuvchining o'z sharhi doim 1-sahifaning boshida** va
   * keyingi sahifalarda takrorlanmaydi (§3.24, P0). Ilova kitob
   * sahifasida faqat 1-sahifani ko'rsatadi: sharhi 2-sahifada qolgan
   * odamga "+15 — sharh qoldiring" chiqib, u eski sharhini ko'rmasdan
   * ustidan yozib yuborardi.
   *
   * `meta.total` o'zgarmaydi — o'z sharhi ham umumiy songa kiradi.
   */
  async listForBook(
    bookId: string,
    query: ReviewsQueryDto,
    currentUserId?: string,
  ): Promise<PaginatedResult<ReviewDto>> {
    // Yulduz filtri bilan "o'z sharhim 1-sahifada" qoidasi
    // **qo'llanmaydi**: 3 yulduzli o'z sharhini "faqat 5
    // yulduzlilar" ro'yxatiga qo'shish filtrni yolg'onga
    // chiqarardi (§3.24).
    const own =
      currentUserId && query.rating === undefined
        ? await this.repo.findOne({
            where: { bookId, userId: currentUserId },
            relations: REVIEW_RELATIONS,
          })
        : null;

    const isFirstPage = query.page === 1;
    // Yashirilgan (va `PRE` rejimida tasdiqlanmagan) sharh
    // ro'yxatdan chiqariladi; o'z sharhi esa har holatda ko'rinadi
    // — muallif uni `status` bilan ko'rishi kerak (§3.24).
    const visible = In(visibleStatuses((await this.reviewSettings.getModeration()).mode));
    const ratingFilter = query.rating === undefined ? {} : { rating: query.rating };
    // O'z sharhi umumiy oqimdan chiqariladi — aks holda 1-sahifada
    // ham, o'z o'rnida ham ikki marta chiqardi.
    const where = own
      ? { bookId, id: Not(own.id), status: visible, ...ratingFilter }
      : { bookId, status: visible, ...ratingFilter };
    // 1-sahifada bitta o'rin o'z sharhiga ketadi, keyingi sahifalar
    // esa shu bitta element hisobiga suriladi.
    const skip = own && !isFirstPage ? query.skip - 1 : query.skip;
    const take = own && isFirstPage ? query.limit - 1 : query.limit;

    // `take: 0` ni TypeORM'ga **berib bo'lmaydi**: JOIN bo'lgan so'rovda
    // u "nol qator" emas, "limitsiz" degani bo'lib, butun jadvalni
    // qaytaradi (`limit=1` da sinab ko'rilgan). Bu holat faqat
    // `limit=1` va o'z sharhi bo'lganda yuzaga keladi — o'shanda
    // sahifada faqat o'z sharhi turadi, qolganini so'rash shart emas.
    const [reviews, total] =
      take === 0
        ? [[] as Review[], await this.repo.count({ where })]
        : await this.repo.findAndCount({
            where,
            relations: REVIEW_RELATIONS,
            order: reviewOrder(query.sort),
            skip,
            take,
          });

    const page = own && isFirstPage ? [own, ...reviews] : reviews;
    return new PaginatedResult(
      page.map((r) => ReviewDto.from(r, currentUserId)),
      // `total` o'z sharhisiz hisoblangan — uni qaytarib qo'shamiz.
      own ? total + 1 : total,
      query.page,
      query.limit,
    );
  }

  /**
   * Sharhlar ekranining sarlavhasi va yulduzlar taqsimoti (§3.24).
   *
   * `ratingCount` — barcha baholar, `reviewCount` — matn yozilganlari:
   * baho matnsiz ham qo'yiladi, shuning uchun ikkisi teng emas.
   * `avgRating` kitob yozuvidan olinmaydi, shu yerda qaytadan
   * hisoblanadi — u inkremental yangilanadi va yaxlitlash xatosi
   * to'planishi mumkin.
   */
  async summaryForBook(bookId: string): Promise<ReviewSummaryDto> {
    const rows = await this.repo
      .createQueryBuilder('r')
      .select('r.rating', 'rating')
      .addSelect('COUNT(*)::int', 'count')
      .addSelect("COUNT(*) FILTER (WHERE r.text IS NOT NULL AND btrim(r.text) <> '')::int", 'texts')
      .where('r.bookId = :bookId', { bookId })
      .andWhere('r.deleted_at IS NULL')
      // Yashirilgan sharh o'rtacha bahoga ham, songa ham kirmaydi
      // (§4): aks holda reklama sharhi ko'rinmasa ham kitob
      // bahosini pasaytirib turardi.
      .andWhere('r.status IN (:...statuses)', {
        statuses: visibleStatuses((await this.reviewSettings.getModeration()).mode),
      })
      .groupBy('r.rating')
      .getRawMany<{ rating: number; count: number; texts: number }>();

    const ratingCount = rows.reduce((sum, r) => sum + r.count, 0);
    const reviewCount = rows.reduce((sum, r) => sum + r.texts, 0);
    const weighted = rows.reduce((sum, r) => sum + r.rating * r.count, 0);

    // Taqsimot — foizda (dizayndagi bar kengligi). Bahosi yo'q yulduz
    // ham 0 bo'lib qaytadi, shunda ilova beshta qatorni doim chizadi.
    const distribution: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    for (const row of rows) {
      distribution[String(row.rating)] =
        ratingCount > 0 ? Math.round((row.count / ratingCount) * 100) : 0;
    }

    return {
      avgRating: ratingCount > 0 ? Math.round((weighted / ratingCount) * 100) / 100 : 0,
      ratingCount,
      reviewCount,
      distribution,
    };
  }

  /** Sharh yuborish/yangilash (har kitobga bitta) + kitob reytingini yangilash. */
  async upsert(userId: string, bookId: string, dto: UpsertReviewDto): Promise<ReviewDto> {
    const book = await this.bookRepo.findOne({ where: { id: bookId } });
    if (!book || book.status !== BookStatus.PUBLISHED) {
      throw new NotFoundException('review.book_not_found');
    }

    const existing = await this.repo.findOne({ where: { userId, bookId } });

    // Sharh/reyting faqat kitobni o'qib/eshitib tugatgandan keyin
    // (§3.24). Chegara `earnRules[BOOK_FINISHED].params.thresholdPercent`
    // dan olinadi, ya'ni "tugatildi" sharh va yong'oq uchun bitta
    // ma'noda.
    //
    // Tarix: shart 2026 ning boshida mobil ilova talabiga ko'ra
    // vaqtincha olib qo'yilgan edi; 2026-10-31 feedback'ida mobil
    // komanda uni **qaytarishni so'radi** (band #2) — ilova endi
    // baholash ekranini kitob tugaganda ochadi, ya'ni progress
    // allaqachon chegaradan o'tgan bo'ladi.
    //
    // Shart faqat **yangi** sharhga qo'llanadi. Mavjud sharhni
    // tahrirlash bloklanmaydi: `upsert` yagona yozish yo'li, ya'ni
    // aks holda shart o'chiq bo'lgan oylarda sharh qoldirgan odam
    // (yoki progressi `hasCompletedReading` shartini boshqa
    // qanoatlantirmaydigan — `finishedAt` yo'q, eski AUDIO yozuvi
    // `chapterIndex` siz) o'z matnini **tuzata olmay**, eski sharhi
    // esa ommaviy qolib ketardi. O'qimasdan sharh yozib bo'lmaydi —
    // himoyaning maqsadi shu — va u saqlanadi.
    //
    // `code` beriladi: ilova xatoni matndan ajratmasin (band #12 —
    // til o'zgarsa matn bo'yicha tekshirish buziladi).
    //
    // Shart **sozlama ostida** (`reviewSettings.requireCompletion`,
    // standart o'chiq). Sabab — do'konga chiqish oynasi: backend
    // ilovadan oldin yangilanadi va eski ilovada baholash ekrani
    // kitob tugashidan qat'i nazar ochiladi, ya'ni shart yoqiq
    // bo'lsa o'sha foydalanuvchilar `403` olardi. Yangi ilova
    // chiqqan kuni admin paneldan yoqiladi.
    if (
      !existing &&
      (await this.reviewSettings.requiresCompletion()) &&
      !(await this.library.hasCompletedReading(userId, bookId))
    ) {
      throw new ForbiddenException({
        message: 'review.not_finished',
        code: 'REVIEW_NOT_ALLOWED',
      });
    }

    const review = existing ?? this.repo.create({ userId, bookId });
    const text = dto.text ?? null;
    // **Haqiqiy** tahrir bo'lsagina moderatsiya qaytadan
    // boshlanadi. Aks holda admin yashirgan sharh egasi
    // o'zgartirmasdan qayta yuborib, uni o'z-o'zidan qayta
    // ko'rsatib olardi: holat `PENDING` bo'lib, `POST` rejimida
    // u yana ko'rinar, admin sababi esa o'chib ketardi.
    const changed = !existing || existing.rating !== dto.rating || existing.text !== text;
    review.rating = dto.rating;
    review.text = text;

    let flags = review.autoFlags ?? [];
    if (changed) {
      // Matn o'zgargandan keyin eski tasdiq boshqa matnga
      // tegishli bo'lardi. Berilgan +15 qayta berilmaydi —
      // ledger kaliti bitta.
      flags = screenReview(review.text, (await this.reviewSettings.getModeration()).auto);
      review.status = flags.length ? ReviewStatus.REJECTED : ReviewStatus.PENDING;
      review.moderationReason = autoReason(flags);
      review.autoFlags = flags;
      // Avto-moderatsiyada qaror egasi yo'q (§7.3).
      review.moderatedById = null;
      review.moderatedAt = flags.length ? new Date() : null;
    }
    await this.repo.save(review);

    await this.recalculate(bookId);

    // Avto-rad ham jurnalga tushadi (§7.3: `actor: null`) — aks
    // holda "sharhim nega yashirilgan" degan savolga javob
    // beradigan iz qolmasdi.
    if (changed && flags.length) {
      await this.audit.record({
        actorId: null,
        action: 'REVIEW_REJECT',
        entityType: 'REVIEW',
        entityId: review.id,
        entityLabel: localize(book.title ?? null, 'uz') || bookId,
        reason: autoReason(flags) ?? undefined,
        after: { status: ReviewStatus.REJECTED, autoFlags: flags },
      });
    }

    const saved = await this.repo.findOne({
      where: { id: review.id },
      relations: REVIEW_RELATIONS,
    });
    return ReviewDto.from(saved!, userId);
  }

  /** O'z sharhini o'chirish. */
  async removeOwn(userId: string, bookId: string): Promise<void> {
    const review = await this.repo.findOne({ where: { userId, bookId } });
    if (!review) {
      throw new NotFoundException('review.not_found');
    }
    await this.repo.remove(review);
    await this.recalculate(bookId);
  }

  /** Admin moderatsiya: istalgan sharhni o'chirish. */
  async removeById(id: string): Promise<void> {
    const review = await this.repo.findOne({ where: { id } });
    if (!review) {
      throw new NotFoundException('review.not_found');
    }
    await this.repo.remove(review);
    await this.recalculate(review.bookId);
  }

  /** Admin moderatsiya: barcha sharhlar (kitob bo'yicha filtr ixtiyoriy). */
  async listAdmin(filter: AdminReviewFilterDto): Promise<PaginatedResult<AdminReviewDto>> {
    const [reviews, total] = await this.repo.findAndCount({
      where: {
        ...(filter.bookId ? { bookId: filter.bookId } : {}),
        ...(filter.status ? { status: filter.status } : {}),
      },
      relations: ADMIN_REVIEW_RELATIONS,
      order: { createdAt: 'DESC' },
      skip: filter.skip,
      take: filter.limit,
    });
    return new PaginatedResult(
      reviews.map((r) => AdminReviewDto.fromAdmin(r)),
      total,
      filter.page,
      filter.limit,
    );
  }

  /**
   * Moderatsiya qarori (`moderation.md` §4.2).
   *
   * Idempotent: bir xil holat qayta yuborilsa `200` qaytadi,
   * lekin jurnalga yozilmaydi va mukofot qayta berilmaydi.
   *
   * `APPROVED` da +15 yong'oq **shu yerda** beriladi: sharh
   * yozilganda emas (moderatsiyadan o'tishi mumkin emas), balki
   * tasdiqlangandan keyin. Ledger kaliti `REVIEW:{userId}:{bookId}`
   * — sharh o'chirilib qayta yozilsa yoki qayta tasdiqlansa
   * ikkinchi marta berilmaydi.
   */
  async moderate(
    reviewId: string,
    adminId: string,
    dto: ModerateReviewDto,
  ): Promise<AdminReviewDto> {
    if (dto.status !== ReviewStatus.APPROVED && dto.status !== ReviewStatus.REJECTED) {
      throw new BadRequestException('review.moderation_status_invalid');
    }
    // Yashirishning sababi **majburiy**: panelda u foydalanuvchiga
    // ko'rsatiladigan izoh va keyin "nega yashirilgan" degan
    // savolga javob beradi.
    if (dto.status === ReviewStatus.REJECTED && !dto.reason) {
      throw new BadRequestException('review.moderation_reason_required');
    }

    const review = await this.repo.findOne({
      where: { id: reviewId },
      relations: ADMIN_REVIEW_RELATIONS,
    });
    if (!review) {
      throw new NotFoundException('review.not_found');
    }

    const before = { status: review.status, moderationReason: review.moderationReason };
    const reason = dto.reason ?? null;
    // Hech narsa o'zgarmasa — hech narsa yozilmaydi. Faqat
    // holatni solishtirish yetmasdi: admin sababni jimgina
    // qayta yozib, jurnalda iz qoldirmasdi.
    const unchanged = review.status === dto.status && review.moderationReason === reason;
    const statusChanged = review.status !== dto.status;

    const rule = await this.reviewSettings.getRewardRule();
    const minChars = Number(rule.params?.minChars ?? 0);
    const text = (review.text ?? '').trim();
    // Mukofot faqat holat **o'zgarganda**: migratsiyada
    // `APPROVED` qilingan eski sharhga admin yana `APPROVED`
    // yuborsa, u moderatsiyadan o'tmagan sharhga +15 bergan
    // bo'lardi (qaror 8: eski sharhlarga berilmaydi). Ledger
    // kaliti takrorni baribir to'xtatadi, lekin bu yerda
    // niyatning o'zi boshqa.
    //
    // `text.length > 0` alohida: admin `minChars` ni o'chirib
    // qo'ysa chegara nolga tushar va **matnsiz baho** ham +15
    // olardi (`''.length >= 0`).
    const eligible =
      statusChanged &&
      dto.status === ReviewStatus.APPROVED &&
      text.length > 0 &&
      text.length >= minChars;

    if (unchanged) {
      return AdminReviewDto.fromAdmin(review, false);
    }

    const rewardGranted = await this.dataSource.transaction(async (em) => {
      await em.update(
        Review,
        { id: reviewId },
        {
          status: dto.status,
          // Sabab admin izohi bilan almashadi (§4.2 javobida
          // tasdiqlangan sharhda `moderationReason: null`).
          moderationReason: reason,
          moderatedAt: new Date(),
          moderatedById: adminId,
          // `autoFlags` esa **saqlanadi**: nega avtomatik
          // yashirilgani (yoki nimaga qaramay tasdiqlangani)
          // keyin ham ko'rinib turishi kerak.
        },
      );

      if (!eligible) return false;

      const award = await this.ledger.awardByRule(
        rule,
        {
          userId: review.userId,
          idempotencyKey: `REVIEW:${review.userId}:${review.bookId}`,
          dayKey: toDayKey(new Date()),
        },
        em,
      );
      if (!award.awarded) return false;

      await this.celebrations.emit(em, {
        userId: review.userId,
        type: CelebrationType.REVIEW_APPROVED,
        idempotencyKey: `REVIEWC:${review.userId}:${review.bookId}`,
        payload: { bookId: review.bookId, acorns: award.amount },
      });
      return true;
    });

    // Yashirilgan sharh reytingdan chiqadi, qayta ko'rsatilgani
    // qaytadi — ikkisi ham kitob ko'rsatkichini o'zgartiradi.
    await this.recalculate(review.bookId);

    const saved = await this.repo.findOne({
      where: { id: reviewId },
      relations: ADMIN_REVIEW_RELATIONS,
    });

    await this.audit.record({
      actorId: adminId,
      action: dto.status === ReviewStatus.APPROVED ? 'REVIEW_APPROVE' : 'REVIEW_REJECT',
      entityType: 'REVIEW',
      entityId: reviewId,
      entityLabel: localize(review.book?.title ?? null, 'uz') || review.bookId,
      reason: reason ?? undefined,
      before,
      after: { status: dto.status, moderationReason: reason },
    });

    return AdminReviewDto.fromAdmin(saved ?? review, rewardGranted);
  }

  // ── Admin javobi ────────────────────────────────────────────────

  /**
   * Admin: sharhga javob berish yoki mavjud javobni yangilash. Javob hammaga
   * (ommaviy ro'yxatda) ko'rinadi. Faqat **birinchi** javobda sharh egasiga
   * bildirishnoma ketadi — tahrirlashda qayta bezovta qilmaymiz.
   */
  async reply(reviewId: string, adminId: string, dto: ReplyReviewDto): Promise<ReviewDto> {
    const review = await this.repo.findOne({
      where: { id: reviewId },
      relations: REVIEW_RELATIONS,
    });
    if (!review) {
      throw new NotFoundException('review.not_found');
    }

    const isFirstReply = !review.adminReply;
    review.adminReply = dto.text.trim();
    review.adminReplyAt = new Date();
    review.adminReplyById = adminId;
    await this.repo.save(review);

    if (isFirstReply) {
      await this.notifyReviewOwner(review);
    }

    const saved = await this.repo.findOne({
      where: { id: reviewId },
      relations: REVIEW_RELATIONS,
    });
    return ReviewDto.from(saved!);
  }

  /** Admin: sharhdagi javobni olib tashlash. */
  async removeReply(reviewId: string): Promise<ReviewDto> {
    const review = await this.repo.findOne({
      where: { id: reviewId },
      relations: REVIEW_RELATIONS,
    });
    if (!review) {
      throw new NotFoundException('review.not_found');
    }
    if (!review.adminReply) {
      throw new NotFoundException('review.reply_not_found');
    }
    review.adminReply = null;
    review.adminReplyAt = null;
    review.adminReplyById = null;
    review.adminReplyBy = null;
    await this.repo.save(review);
    return ReviewDto.from(review);
  }

  /**
   * Sharh egasiga "javob berildi" bildirishnomasi (in-app + push). Xato bo'lsa
   * javobning o'zi saqlanib qolishi kerak — shuning uchun faqat loglanadi.
   */
  private async notifyReviewOwner(review: Review): Promise<void> {
    // Matn **sozlamadagi shablondan** (`REVIEW_REPLY`): koddagi
    // matn qolsa, admin adminkadan o'zgartirgani hech qayerga
    // ta'sir qilmasdi. Shablon o'chirilgan bo'lsa yuborilmaydi —
    // bu ham adminning qarori.
    // `try` modul chegarasida qoladi: `send` o'zi xato
    // tashlamaydi, lekin bu boshqa modulning va'dasi — buzilsa,
    // admin javobi saqlangani holda `500` qaytarardi.
    try {
      const result = await this.templates.send('REVIEW_REPLY', review.userId, {
        name: review.user?.fullName ?? '',
        // Ko'p tilli obyekt: tarjima qabul qiluvchining tilida,
        // shablon render qilinadigan joyda bajariladi.
        bookTitle: review.book?.title ?? { uz: '' },
        bookId: review.bookId,
      });

      if (!result.sent && result.reason) {
        this.logger.debug(
          `Sharh javobi bildirishnomasi yuborilmadi (review=${review.id}): ${result.reason}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Sharh javobi bildirishnomasi yuborilmadi (review=${review.id})`,
        error as Error,
      );
    }
  }

  /**
   * Kitobning `avgRating` va `reviewCount` ustunlarini **qayta
   * hisoblaydi**.
   *
   * Oldin delta arifmetikasi ishlatilardi (`avgRating * reviewCount
   * ± rating`). Moderatsiya bilan u ishlamaydi: sharh yashirilsa
   * yoki qayta ko'rsatilsa, qancha qo'shib-ayirish kerakligi
   * sharhning **oldingi ko'rinishiga** bog'liq bo'lib qolardi va
   * har bir yo'l uchun alohida delta kerak bo'lardi. Qayta hisoblash
   * bitta so'rov va har doim to'g'ri — yaxlitlash xatosi ham
   * to'planmaydi.
   *
   * Yondoshtirilgan foyda: eski kodda tahrirda `existing.rating`
   * allaqachon yangi qiymat bo'lib qolar (bitta obyekt) va baho
   * o'zgartirilsa kitob bahosi umuman yangilanmasdi.
   */
  private async recalculate(bookId: string): Promise<void> {
    const statuses = visibleStatuses((await this.reviewSettings.getModeration()).mode);
    await this.bookRepo.manager.query(
      `UPDATE books b
          SET "avgRating" = COALESCE(agg.avg, 0),
              "reviewCount" = COALESCE(agg.cnt, 0)
         FROM (
           SELECT ROUND(AVG(rating)::numeric, 2) AS avg, COUNT(*)::int AS cnt
             FROM reviews
            WHERE "bookId" = $1::uuid
              AND deleted_at IS NULL
              AND status = ANY($2::varchar[])
         ) agg
        WHERE b.id = $1::uuid`,
      [bookId, statuses],
    );
  }
}
