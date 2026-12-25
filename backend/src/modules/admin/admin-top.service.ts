import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { PurchaseStatus } from '@modules/purchase/purchase-status.enum';
import { TopBooksBy, TopBooksQueryDto, TopCategoriesQueryDto } from './dto/stats-query.dto';

/** Reyting bo'yicha tartiblashda kamida shuncha sharh (bitta 5★ yuqoriga chiqmasin). */
export const MIN_REVIEWS_FOR_RANKING = 3;
const TZ = 'Asia/Tashkent';

/** Har qatorda **barcha** ko'rsatkichlar — `by` faqat tartibni tanlaydi. */
export interface TopMetrics {
  /** O'qigan/tinglagan foydalanuvchilar (v2 sessiyalar + v1 progress). */
  readers: number;
  /** Tasdiqlangan o'qish/tinglash vaqti, daqiqa (v2 sessiyalar). */
  minutes: number;
  /** Kitobni tugatganlar (`finishedAt`; bir odam bir kitobda bir marta). */
  completions: number;
  salesCount: number;
  revenue: number;
}

export interface TopBookRow extends TopMetrics {
  bookId: string;
  title: LocalizedText;
  avgRating: number;
  reviewCount: number;
}

export interface TopCategoryRow extends TopMetrics {
  categoryId: string;
  name: LocalizedText;
}

/**
 * `by` → `ORDER BY` (oq ro'yxat — foydalanuvchi qiymati SQL'ga tushmaydi).
 * `sales` — eski standart; obuna modelida xarid kam (prodda 4 ta), shuning
 * uchun standart endi `engagement` (B19: "Ma'lumot yo'q" shundan edi).
 */
const ORDER: Record<TopBooksBy, string> = {
  [TopBooksBy.ENGAGEMENT]: 'readers DESC, minutes DESC',
  [TopBooksBy.MINUTES]: 'minutes DESC, readers DESC',
  [TopBooksBy.READS]: 'readers DESC, minutes DESC',
  [TopBooksBy.COMPLETIONS]: 'completions DESC, readers DESC',
  [TopBooksBy.SALES]: 'sales_count DESC, revenue DESC',
  [TopBooksBy.RATING]: 'avg_rating DESC, review_count DESC',
};

/** `by` bo'yicha ko'rsatkichi 0 bo'lgan qatorlar ro'yxatga chiqmaydi. */
const NONZERO: Record<TopBooksBy, string> = {
  [TopBooksBy.ENGAGEMENT]: 'readers > 0',
  [TopBooksBy.MINUTES]: 'minutes > 0',
  [TopBooksBy.READS]: 'readers > 0',
  [TopBooksBy.COMPLETIONS]: 'completions > 0',
  [TopBooksBy.SALES]: 'sales_count > 0',
  [TopBooksBy.RATING]: `review_count >= ${MIN_REVIEWS_FOR_RANKING}`,
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const DAY_FROM = (column: string) =>
  `($1::date IS NULL OR ${column} >= ($1::date)::timestamp AT TIME ZONE '${TZ}')`;
const DAY_TO = (column: string) =>
  `($2::date IS NULL OR ${column} < (($2::date) + 1)::timestamp AT TIME ZONE '${TZ}')`;

/**
 * Kitob bo'yicha ko'rsatkichlar (CTE). `$1`/`$2` — davr (Toshkent kunlari,
 * `null` — chegarasiz). Har ko'rsatkich **bitta** `GROUP BY` — kitoblar
 * soniga chiziqli (korrelyatsiyali pastki so'rov kvadratik o'sardi).
 *
 * Tugatish — kanonik `reading_progress."finishedAt"` (foiz emas: audioda
 * foiz bob ichidagi o'rin), bitta foydalanuvchi bir kitobda bir marta
 * (elektron + audio = 1).
 */
const BOOK_METRICS = `
  sessions AS (
    SELECT book_id, user_id, accepted_seconds
      FROM activity_sessions
     WHERE accepted_seconds > 0 AND ${DAY_FROM('started_at')} AND ${DAY_TO('started_at')}
  ), readers AS (
    SELECT book_id, user_id FROM sessions
    UNION
    SELECT "bookId", "userId" FROM reading_progress
     WHERE percent > 0 AND ${DAY_FROM('updated_at')} AND ${DAY_TO('updated_at')}
  ), finishers AS (
    SELECT DISTINCT "bookId" AS book_id, "userId" AS user_id FROM reading_progress
     WHERE "finishedAt" IS NOT NULL AND ${DAY_FROM('"finishedAt"')} AND ${DAY_TO('"finishedAt"')}
  ), book_readers AS (
    SELECT book_id, count(*) AS readers FROM readers GROUP BY 1
  ), book_minutes AS (
    SELECT book_id, sum(accepted_seconds) / 60 AS minutes FROM sessions GROUP BY 1
  ), book_finishers AS (
    SELECT book_id, count(*) AS completions FROM finishers GROUP BY 1
  ), sales AS (
    SELECT "bookId" AS book_id, count(*) AS sales_count, COALESCE(sum(amount), 0) AS revenue
      FROM purchases
     WHERE status = '${PurchaseStatus.PAID}' AND ${DAY_FROM('"paidAt"')} AND ${DAY_TO('"paidAt"')}
     GROUP BY 1
  )`;

/**
 * Top kitoblar va kategoriyalar (B19, taqdimot 3.8). Avval faqat kitob
 * xaridiga tayanardi — obuna modelida deyarli bo'sh edi.
 * O'chirilgan kitoblar ikkala hisobotda ham sanalmaydi.
 */
@Injectable()
export class AdminTopService {
  constructor(private readonly dataSource: DataSource) {}

  async topBooks(query: TopBooksQueryDto): Promise<TopBookRow[]> {
    const by = query.by ?? TopBooksBy.ENGAGEMENT;
    const params = [...this.range(query), query.limit ?? 10];
    const rows: Record<string, any>[] = await this.dataSource.query(
      `WITH ${BOOK_METRICS}, ranked AS (
         SELECT b.id AS book_id, b.title,
                COALESCE(b."avgRating", 0)::float AS avg_rating,
                COALESCE(b."reviewCount", 0)::int AS review_count,
                COALESCE(r.readers, 0)::int AS readers,
                COALESCE(m.minutes, 0)::int AS minutes,
                COALESCE(f.completions, 0)::int AS completions,
                COALESCE(sa.sales_count, 0)::int AS sales_count,
                COALESCE(sa.revenue, 0)::bigint AS revenue
           FROM books b
           LEFT JOIN book_readers r ON r.book_id = b.id
           LEFT JOIN book_minutes m ON m.book_id = b.id
           LEFT JOIN book_finishers f ON f.book_id = b.id
           LEFT JOIN sales sa ON sa.book_id = b.id
          WHERE b.deleted_at IS NULL
            ${by === TopBooksBy.RATING ? `AND b.status = '${BookStatus.PUBLISHED}'` : ''}
       )
       SELECT * FROM ranked
        WHERE ${NONZERO[by]}
        ORDER BY ${ORDER[by]}
        LIMIT $3`,
      params,
    );
    return rows.map((row) => ({
      bookId: row.book_id,
      title: row.title,
      avgRating: Number(row.avg_rating),
      reviewCount: row.review_count,
      ...this.metrics(row),
    }));
  }

  async topCategories(query: TopCategoriesQueryDto): Promise<TopCategoryRow[]> {
    // `rating` kategoriyada yo'q — DTO uni rad etadi.
    const by = query.by ?? TopBooksBy.ENGAGEMENT;
    const params = [...this.range(query), query.limit ?? 10];
    const rows: Record<string, any>[] = await this.dataSource.query(
      `WITH ${BOOK_METRICS}, category_books AS (
         SELECT bc."categoriesId" AS category_id, bc."booksId" AS book_id
           FROM book_categories bc
           JOIN books b ON b.id = bc."booksId" AND b.deleted_at IS NULL
       ), cat_readers AS (
         SELECT cb.category_id, count(DISTINCT r.user_id) AS readers
           FROM readers r JOIN category_books cb ON cb.book_id = r.book_id GROUP BY 1
       ), cat_minutes AS (
         SELECT cb.category_id, sum(s.accepted_seconds) / 60 AS minutes
           FROM sessions s JOIN category_books cb ON cb.book_id = s.book_id GROUP BY 1
       ), cat_finishers AS (
         SELECT cb.category_id, count(*) AS completions
           FROM finishers f JOIN category_books cb ON cb.book_id = f.book_id GROUP BY 1
       ), cat_sales AS (
         SELECT cb.category_id, sum(sa.sales_count) AS sales_count, sum(sa.revenue) AS revenue
           FROM sales sa JOIN category_books cb ON cb.book_id = sa.book_id GROUP BY 1
       ), ranked AS (
         SELECT c.id AS category_id, c.name,
                COALESCE(r.readers, 0)::int AS readers,
                COALESCE(m.minutes, 0)::int AS minutes,
                COALESCE(f.completions, 0)::int AS completions,
                COALESCE(sa.sales_count, 0)::int AS sales_count,
                COALESCE(sa.revenue, 0)::bigint AS revenue
           FROM categories c
           LEFT JOIN cat_readers r ON r.category_id = c.id
           LEFT JOIN cat_minutes m ON m.category_id = c.id
           LEFT JOIN cat_finishers f ON f.category_id = c.id
           LEFT JOIN cat_sales sa ON sa.category_id = c.id
          WHERE c.deleted_at IS NULL
       )
       SELECT * FROM ranked
        WHERE ${NONZERO[by]}
        ORDER BY ${ORDER[by]}
        LIMIT $3`,
      params,
    );
    return rows.map((row) => ({
      categoryId: row.category_id,
      name: row.name,
      ...this.metrics(row),
    }));
  }

  private metrics(row: Record<string, any>): TopMetrics {
    return {
      readers: row.readers,
      minutes: row.minutes,
      completions: row.completions,
      salesCount: row.sales_count,
      revenue: Number(row.revenue),
    };
  }

  /** `[from, to]` (Toshkent kunlari) yoki `null` — chegarasiz. */
  private range(query: { from?: string; to?: string }): [string | null, string | null] {
    const from = query.from ?? null;
    const to = query.to ?? null;
    for (const day of [from, to]) {
      if (day !== null && !isRealDay(day)) {
        throw new BadRequestException('admin.stats_range_invalid');
      }
    }
    if (from && to && from > to) {
      throw new BadRequestException('admin.stats_range_invalid');
    }
    return [from, to];
  }
}

function isRealDay(day: string): boolean {
  if (!DATE_ONLY.test(day)) return false;
  const time = Date.parse(`${day}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === day;
}
