import { Injectable, Logger } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { Book } from '@modules/catalog/books/book.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { expectedBookSeconds } from './expected-reading-time';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { BookV2Meta } from '@modules/catalog/books/book-v2-meta.entity';
import { AcornCode } from './acorn-code.enum';
import { AntiCheatRules } from './anti-cheat';
import { hasEnoughTime, reachedThreshold } from './book-finish';

/** `BOOK_FINISHED.payload.nextBook` (§3.10). */
export interface NextBook {
  bookId: string;
  title: LocalizedText;
  coverUrl: string | null;
  /**
   * Ko'p tilli: `title` ham shunday (§3.10 da `title (i18n)`),
   * ya'ni ilova bu obyektda allaqachon lokalizatsiya qiladi.
   * Bitta tilga siqib yuborish — bayram keyinroq, boshqa tilda
   * ochilganda noto'g'ri tilni ko'rsatish demakdir.
   */
  authorName: LocalizedText | null;
  formats: BookFormat[];
  reason: 'SAME_SERIES' | 'SAME_AUTHOR' | 'SAME_CATEGORY';
}

export interface BookFinishCheck {
  /** Kitob tugatilgan deb hisoblanadimi. */
  finished: boolean;
  /** Nega hisoblanmagani — jurnalga va admin tekshiruviga. */
  reason?: 'NOT_REACHED' | 'NOT_ENOUGH_TIME' | 'NO_MEASURE';
  consumedSeconds: number;
  expectedSeconds: number | null;
}

/**
 * Kitob tugatilganini aniqlaydi va `BOOK_FINISHED` payload'ini
 * yig'adi (BACKEND_API.md §4.3/5, §3.10).
 *
 * Mas'uliyat chegarasi: bu servis **qaror** qabul qiladi va
 * ma'lumot yig'adi; yong'oq berish va bayram yozish qoidalar
 * dvigatelining ishi.
 */
@Injectable()
export class BookProgressService {
  private readonly logger = new Logger(BookProgressService.name);

  /** Tugatish shartlarini tekshiradi (§4.3 "ikki shart"). */
  async check(
    em: EntityManager,
    input: {
      userId: string;
      bookId: string;
      format: BookFormat;
      currentPercent: number;
      thresholdPercent: number;
      rules: AntiCheatRules;
    },
  ): Promise<BookFinishCheck> {
    // Arzon tekshiruv birinchi: heartbeat'larning aksariyati
    // chegaraga yetmaydi, so'rovlar esa foydalanuvchi qulfi
    // ostida ishlaydi va uning boshqa qurilmalarini kutishga
    // majbur qiladi.
    if (!reachedThreshold(input.currentPercent, input.thresholdPercent)) {
      return { finished: false, reason: 'NOT_REACHED', consumedSeconds: 0, expectedSeconds: null };
    }

    const consumedSeconds = await this.consumedSeconds(
      em,
      input.userId,
      input.bookId,
      input.rules.maxDailyMinutes,
    );
    const expectedSeconds = await expectedBookSeconds(em, {
      bookId: input.bookId,
      secondsPerPage: input.rules.ebookSecondsPerPage,
    });

    if (expectedSeconds === null) {
      this.logger.warn(`Kitob ${input.bookId}: kutilgan vaqt yo'q — tugatish tasdiqlanmadi.`);
      return { finished: false, reason: 'NO_MEASURE', consumedSeconds, expectedSeconds };
    }
    if (!hasEnoughTime(consumedSeconds, expectedSeconds, input.rules.minFinishShare)) {
      return { finished: false, reason: 'NOT_ENOUGH_TIME', consumedSeconds, expectedSeconds };
    }
    return { finished: true, consumedSeconds, expectedSeconds };
  }

  /**
   * `BOOK_FINISHED` bayrami uchun ma'lumot (§3.10).
   *
   * `finishedThisYearIndex` ledgerdan sanaladi — alohida marafon
   * jadvali hali yo'q, ledger esa haqiqat manbai.
   */
  async celebrationPayload(
    em: EntityManager,
    input: {
      userId: string;
      bookId: string;
      acorns: number;
      reviewRewardAcorns: number;
    },
  ): Promise<Record<string, unknown>> {
    const book = await em.findOne(Book, {
      where: { id: input.bookId },
      relations: { authors: true, categories: true, editions: true },
    });

    return {
      bookId: input.bookId,
      title: book?.title ?? null,
      // `pageCount` bo'lmasa `null` (§3.10).
      pages: book?.editions?.find((e) => e.format === BookFormat.EBOOK)?.pageCount ?? null,
      days: await this.daysSpent(em, input.userId, input.bookId),
      finishedThisYearIndex: await this.finishedThisYear(em, input.userId),
      acorns: input.acorns,
      reviewRewardAcorns: input.reviewRewardAcorns,
      nextBook: book ? await this.nextBook(em, input.userId, book) : null,
    };
  }

  /**
   * Kitobga sarflangan kontent soniyalari (ikkala format birga).
   *
   * Tugatish kitob bo'yicha bir marta hisoblanadi (§4.3/5:
   * `BOOK:{userId}:{bookId}`), shuning uchun audio va e-kitobda
   * o'tkazilgan vaqt qo'shiladi: yarmini tinglab, yarmini o'qigan
   * odam ham kitobni tugatgan.
   */
  private async consumedSeconds(
    em: EntityManager,
    userId: string,
    bookId: string,
    maxDailyMinutes: number,
  ): Promise<number> {
    // Har kunning hissasi `maxDailyMinutes` bilan chegaralanadi.
    // Xom yig'indi olinsa, bir kunga sig'maydigan soxta vaqt
    // (24 soatlik oynaga burst qilingan oraliqlar) kitobni
    // "tugatgan" qilib ko'rsatardi — kunlik chegara esa shu paytga
    // qadar faqat `daily_activity` ga qo'llanardi.
    //
    // Kun chegarasi 03:00 Toshkent = UTC + 2 soat (`day-key.ts`).
    const rows = await em.query(
      `SELECT COALESCE(SUM(LEAST(day_seconds, $3::int)), 0)::int AS seconds
         FROM (
           SELECT (((i.from_at AT TIME ZONE 'UTC') + interval '2 hours')::date) AS day_key,
                  SUM(COALESCE(i.content_seconds,
                      EXTRACT(EPOCH FROM (i.to_at - i.from_at))))::int AS day_seconds
             FROM activity_intervals i
             JOIN activity_sessions s ON s.id = i.session_id
            WHERE i.user_id = $1::uuid AND s.book_id = $2::uuid
            GROUP BY 1
         ) per_day`,
      [userId, bookId, maxDailyMinutes * 60],
    );
    return Number(rows[0]?.seconds ?? 0);
  }

  /** Birinchi faollikdan beri necha kun o'tgani (eng kamida 1). */
  private async daysSpent(em: EntityManager, userId: string, bookId: string): Promise<number> {
    const rows = await em.query(
      `SELECT MIN(i.from_at) AS started
         FROM activity_intervals i
         JOIN activity_sessions s ON s.id = i.session_id
        WHERE i.user_id = $1::uuid AND s.book_id = $2::uuid`,
      [userId, bookId],
    );
    const started = rows[0]?.started ? new Date(rows[0].started) : null;
    if (!started) {
      return 1;
    }
    const days = Math.floor((Date.now() - started.getTime()) / (24 * 60 * 60 * 1000));
    return Math.max(1, days + 1);
  }

  /** Shu yilda tugatilgan kitoblar soni (shu kitob bilan birga). */
  private async finishedThisYear(em: EntityManager, userId: string): Promise<number> {
    const year = new Date().getUTCFullYear();
    const rows = await em.query(
      `SELECT COUNT(*)::int AS n FROM acorn_ledger
        WHERE user_id = $1::uuid AND code = $2
          AND day_key >= $3 AND day_key <= $4`,
      [userId, AcornCode.BOOK_FINISHED, `${year}-01-01`, `${year}-12-31`],
    );
    return Number(rows[0]?.n ?? 0);
  }

  /**
   * Keyingi kitob tavsiyasi (§3.10).
   *
   * Tartib: o'sha turkum → o'sha muallif → o'sha kategoriya.
   * Foydalanuvchi hali boshlamagan kitob tanlanadi — tugatgan
   * kitobidan keyin allaqachon o'qiyotganini tavsiya qilish
   * ma'nosiz.
   *
   * QueryBuilder ishlatiladi, xom SQL emas: `book_authors` va
   * `book_categories` ustun nomlarini TypeORM o'zi hosil qiladi
   * (`booksId`/`authorsId`), ularni qo'lda yozish birinchi
   * o'zgarishda sinadi.
   */
  private async nextBook(em: EntityManager, userId: string, book: Book): Promise<NextBook | null> {
    const authorIds = (book.authors ?? []).map((author) => author.id);
    const categoryIds = (book.categories ?? []).map((category) => category.id);
    const seriesId = await this.seriesOf(em, book.id);

    if (!authorIds.length && !categoryIds.length && !seriesId) {
      return null;
    }

    const rank = `CASE
        WHEN m.series_id IS NOT NULL AND m.series_id = :seriesId THEN 0
        WHEN a.id IS NOT NULL THEN 1
        ELSE 2
      END`;

    const row = await em
      .createQueryBuilder(Book, 'b')
      .leftJoin('b.authors', 'a', 'a.id IN (:...authorIds)', { authorIds: orNull(authorIds) })
      .leftJoin('b.categories', 'c', 'c.id IN (:...categoryIds)', {
        categoryIds: orNull(categoryIds),
      })
      .leftJoin(BookV2Meta, 'm', 'm.book_id = b.id')
      .select('b.id', 'id')
      // Tartiblash taxallus bo'yicha: `skip`/`take` va join birga
      // bo'lganda TypeORM xom ifodani taxallus deb izlaydi
      // (CLAUDE.md dagi tuzoq).
      .addSelect(rank, 'match_rank')
      .addSelect(
        `CASE WHEN m.series_id IS NOT NULL AND m.series_id = :seriesId THEN 'SAME_SERIES'
              WHEN a.id IS NOT NULL THEN 'SAME_AUTHOR'
              ELSE 'SAME_CATEGORY' END`,
        'reason',
      )
      .where('b.id != :bookId', { bookId: book.id })
      .andWhere('b.status = :status', { status: BookStatus.PUBLISHED })
      .andWhere('(a.id IS NOT NULL OR c.id IS NOT NULL OR m.series_id = :seriesId)')
      .andWhere(
        `NOT EXISTS (SELECT 1 FROM reading_progress rp
                      WHERE rp."userId" = :userId AND rp."bookId" = b.id)`,
      )
      .setParameters({ seriesId: seriesId ?? null, userId })
      .orderBy('match_rank', 'ASC')
      .addOrderBy('b.avgRating', 'DESC')
      .limit(1)
      .getRawOne<{ id: string; reason: NextBook['reason'] }>();

    if (!row) {
      return null;
    }

    const next = await em.findOne(Book, {
      where: { id: row.id },
      relations: { authors: true, editions: true },
    });
    if (!next) {
      return null;
    }

    return {
      bookId: next.id,
      title: next.title,
      coverUrl: next.coverUrl ?? null,
      authorName: next.authors?.[0]?.name ?? null,
      formats: (next.editions ?? []).map((edition) => edition.format),
      reason: row.reason,
    };
  }

  /** Kitobning turkumi (`BookV2Meta.seriesId`). */
  private async seriesOf(em: EntityManager, bookId: string): Promise<string | null> {
    const meta = await em.findOne(BookV2Meta, {
      where: { bookId },
      select: { bookId: true, seriesId: true } as never,
    });
    return meta?.seriesId ?? null;
  }
}

/**
 * Bo'sh ro'yxat `IN (:...ids)` ni sintaktik xatoga olib keladi —
 * hech narsaga mos kelmaydigan qiymat qo'yiladi.
 */
function orNull(ids: string[]): string[] {
  return ids.length ? ids : ['00000000-0000-0000-0000-000000000000'];
}
