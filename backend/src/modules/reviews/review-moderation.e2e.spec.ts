import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { AcornLedger } from '@modules/gamification/acorn-ledger.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { PaginationDto } from '@common/dto';
import { Review } from './review.entity';
import { ReviewStatus } from './review-status.enum';
import { ReviewsService } from './reviews.service';
import { parseReviewModeration } from './review-moderation';
import { AdminReviewFilterDto } from './dto/review.dto';

loadEnv();

/**
 * Sharh moderatsiyasi — haqiqiy bazada.
 *
 * Nega mock yetmaydi: kafolatning o'zi uch jadval orasidagi
 * kelishuvda (`reviews` ↔ `books.avgRating` ↔ `acorn_ledger`).
 * Mock'da "yashirilgan sharh bahoga kirmaydi" va "+15 ikkinchi
 * marta berilmaydi" degan asosiy qoidalar umuman sinalmasdi —
 * ikkinchisi ledger'ning unikal kalitiga tayanadi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const ADMIN = '00000000-0000-4000-8000-0000000ab001';
const USERS = {
  first: '00000000-0000-4000-8000-0000000ab002',
  second: '00000000-0000-4000-8000-0000000ab003',
};
const IDS = [ADMIN, ...Object.values(USERS)];

describe('Sharh moderatsiyasi (baza bilan)', () => {
  const templates = { send: jest.fn(async () => ({ sent: true, pushed: false })) };
  let dataSource: DataSource;
  let service: ReviewsService;
  let available = true;
  let bookId: string;

  const moderation = { mode: 'POST' as 'POST' | 'PRE', autoModeration: {} };
  const reviewSettings = {
    getModeration: jest.fn(async () =>
      parseReviewModeration({
        moderationMode: moderation.mode,
        autoModeration: moderation.autoModeration,
      }),
    ),
    getRewardRule: jest.fn(async () => ({
      code: 'REVIEW',
      amount: 15,
      isActive: true,
      countsForLeaderboard: false,
      dailyCap: null,
      capUnit: 'COUNT',
      params: { minChars: 20 },
    })),
  };
  const audit = { record: jest.fn() };
  const celebrations = { emit: jest.fn(async () => null) };

  beforeAll(async () => {
    if (process.env.ALLOW_DB_SPEC !== '1' || process.env.NODE_ENV === 'production') {
      available = false;
      return;
    }

    dataSource = new DataSource({
      type: 'postgres',
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT ?? 5432),
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      entities: ['src/**/*.entity.ts'],
      synchronize: false,
    });

    try {
      await dataSource.initialize();
    } catch (error) {
      console.error('Bazaga ulanib bo‘lmadi — test o‘tkazib yuborildi:', error);
      available = false;
      return;
    }

    for (const [index, id] of IDS.entries()) {
      await dataSource.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
         VALUES ($1, $2, $3, 'USER', true, now(), now())
         ON CONFLICT DO NOTHING`,
        [id, `+99800000${String(500 + index)}`, `Sinov ${index}`],
      );
    }

    const [book] = await dataSource.query(
      `SELECT id FROM books WHERE status = 'PUBLISHED' AND deleted_at IS NULL LIMIT 1`,
    );
    if (!book) {
      console.warn('Chop etilgan kitob yo‘q — test o‘tkazib yuborildi.');
      available = false;
      return;
    }
    bookId = book.id;

    const { AcornLedgerService } = await import('@modules/gamification/acorn-ledger.service');
    const ledger = new AcornLedgerService(dataSource.getRepository(AcornLedger), dataSource, {
      bump: jest.fn(),
    } as never);

    service = new ReviewsService(
      dataSource.getRepository(Review),
      dataSource.getRepository(Book),
      { hasCompletedReading: jest.fn(async () => true) } as never,
      reviewSettings as never,
      ledger,
      celebrations as never,
      audit as never,
      dataSource,
      templates as never,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [IDS]);
    await dataSource.destroy();
  });

  async function cleanup() {
    await dataSource.query('DELETE FROM reviews WHERE "userId" = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM acorn_ledger WHERE user_id = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM celebrations WHERE user_id = ANY($1)', [IDS]);
  }

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
    moderation.mode = 'POST';
    moderation.autoModeration = {};
    audit.record.mockClear();
    celebrations.emit.mockClear();
    reviewSettings.getRewardRule.mockResolvedValue({
      code: 'REVIEW',
      amount: 15,
      isActive: true,
      countsForLeaderboard: false,
      dailyCap: null,
      capUnit: 'COUNT',
      params: { minChars: 20 },
    } as never);
  });

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  const LONG_TEXT = 'Juda ajoyib kitob, hammaga tavsiya qilaman!';

  async function reviewOf(userId: string): Promise<any> {
    const [row] = await dataSource.query(
      `SELECT * FROM reviews WHERE "userId" = $1 AND "bookId" = $2`,
      [userId, bookId],
    );
    return row;
  }

  async function bookStats(): Promise<{ avg: string; count: number }> {
    const [row] = await dataSource.query(
      `SELECT "avgRating" AS avg, "reviewCount" AS count FROM books WHERE id = $1`,
      [bookId],
    );
    return row;
  }

  async function acorns(userId: string): Promise<number> {
    const [row] = await dataSource.query(
      `SELECT COALESCE(SUM(amount), 0)::int AS total FROM acorn_ledger
        WHERE user_id = $1 AND code = 'REVIEW'`,
      [userId],
    );
    return row.total;
  }

  it('yangi sharh `PENDING` holatda yoziladi va darhol ko‘rinadi', async () => {
    if (skipIfNoDb()) return;
    await service.upsert(USERS.first, bookId, { rating: 5, text: LONG_TEXT });

    const review = await reviewOf(USERS.first);
    expect(review.status).toBe(ReviewStatus.PENDING);

    // `POST` rejimi: tasdiqlanmagan sharh ham ro'yxatda.
    const list = await service.listForBook(bookId, new PaginationDto());
    expect(list.items.some((item) => item.id === review.id)).toBe(true);
  });

  it('`PRE` rejimida tasdiqlanmagan sharh begonaga ko‘rinmaydi', async () => {
    if (skipIfNoDb()) return;
    await service.upsert(USERS.first, bookId, { rating: 5, text: LONG_TEXT });
    moderation.mode = 'PRE';

    const list = await service.listForBook(bookId, new PaginationDto(), USERS.second);
    expect(list.items.some((item) => item.userName === 'Sinov 1')).toBe(false);

    // Muallif esa o'z sharhini holati bilan ko'radi.
    const mine = await service.listForBook(bookId, new PaginationDto(), USERS.first);
    const own = mine.items.find((item) => item.isMyReview);
    expect(own?.status).toBe(ReviewStatus.PENDING);
  });

  it('tasdiqlash +15 yong‘oq beradi va faqat bir marta', async () => {
    if (skipIfNoDb()) return;
    const created = await service.upsert(USERS.first, bookId, { rating: 5, text: LONG_TEXT });

    const first = await service.moderate(created.id, ADMIN, {
      status: ReviewStatus.APPROVED,
    });
    expect(first.rewardGranted).toBe(true);
    expect(first.status).toBe(ReviewStatus.APPROVED);
    expect(await acorns(USERS.first)).toBe(15);
    expect(celebrations.emit).toHaveBeenCalledTimes(1);

    // Yashirib, qayta tasdiqlasa ham +15 qayta berilmaydi.
    await service.moderate(created.id, ADMIN, {
      status: ReviewStatus.REJECTED,
      reason: 'Tekshiruv uchun',
    });
    const again = await service.moderate(created.id, ADMIN, { status: ReviewStatus.APPROVED });
    expect(again.rewardGranted).toBe(false);
    expect(await acorns(USERS.first)).toBe(15);
  });

  it('qisqa matnli sharhga +15 berilmaydi', async () => {
    if (skipIfNoDb()) return;
    const created = await service.upsert(USERS.first, bookId, { rating: 4, text: 'Yaxshi' });

    const result = await service.moderate(created.id, ADMIN, { status: ReviewStatus.APPROVED });

    expect(result.rewardGranted).toBe(false);
    expect(await acorns(USERS.first)).toBe(0);
  });

  it('yashirilgan sharh kitob bahosidan chiqadi, qayta ko‘rsatilsa qaytadi', async () => {
    if (skipIfNoDb()) return;
    await service.upsert(USERS.first, bookId, { rating: 5, text: LONG_TEXT });
    const second = await service.upsert(USERS.second, bookId, { rating: 1, text: LONG_TEXT });

    expect(await bookStats()).toMatchObject({ count: 2, avg: '3.00' });

    await service.moderate(second.id, ADMIN, {
      status: ReviewStatus.REJECTED,
      reason: 'Reklama havolasi',
    });
    expect(await bookStats()).toMatchObject({ count: 1, avg: '5.00' });

    await service.moderate(second.id, ADMIN, { status: ReviewStatus.APPROVED });
    expect(await bookStats()).toMatchObject({ count: 2, avg: '3.00' });
  });

  it('yashirish sababi majburiy', async () => {
    if (skipIfNoDb()) return;
    const created = await service.upsert(USERS.first, bookId, { rating: 5, text: LONG_TEXT });

    await expect(
      service.moderate(created.id, ADMIN, { status: ReviewStatus.REJECTED }),
    ).rejects.toThrow('review.moderation_reason_required');
  });

  it('bir xil holatni qayta yuborish jurnalga yozilmaydi', async () => {
    if (skipIfNoDb()) return;
    const created = await service.upsert(USERS.first, bookId, { rating: 5, text: LONG_TEXT });

    await service.moderate(created.id, ADMIN, { status: ReviewStatus.APPROVED });
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0][0]).toMatchObject({
      action: 'REVIEW_APPROVE',
      entityType: 'REVIEW',
    });

    audit.record.mockClear();
    await service.moderate(created.id, ADMIN, { status: ReviewStatus.APPROVED });
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('tahrirlangan sharh yana `PENDING` bo‘ladi', async () => {
    if (skipIfNoDb()) return;
    const created = await service.upsert(USERS.first, bookId, { rating: 5, text: LONG_TEXT });
    await service.moderate(created.id, ADMIN, { status: ReviewStatus.APPROVED });

    await service.upsert(USERS.first, bookId, { rating: 4, text: `${LONG_TEXT} Yangi matn.` });

    const review = await reviewOf(USERS.first);
    expect(review.status).toBe(ReviewStatus.PENDING);
    // Baho ham yangilanadi — eski kodda delta nolga teng bo'lib,
    // kitob bahosi o'zgarmay qolardi.
    expect(await bookStats()).toMatchObject({ count: 1, avg: '4.00' });
  });

  it("yashirilgan sharhni egasi o'zgartirmasdan qayta ko'rsatib olmaydi", async () => {
    if (skipIfNoDb()) return;
    const created = await service.upsert(USERS.first, bookId, { rating: 5, text: LONG_TEXT });
    await service.moderate(created.id, ADMIN, {
      status: ReviewStatus.REJECTED,
      reason: 'Reklama havolasi',
    });

    // Aynan o'sha matn va baho bilan qayta yuborish — tahrir emas.
    await service.upsert(USERS.first, bookId, { rating: 5, text: LONG_TEXT });

    const review = await reviewOf(USERS.first);
    expect(review.status).toBe(ReviewStatus.REJECTED);
    expect(review.moderation_reason).toBe('Reklama havolasi');
    expect(review.moderated_by_id).toBe(ADMIN);
    expect(await bookStats()).toMatchObject({ count: 0 });
  });

  it('matnsiz bahoga +15 berilmaydi', async () => {
    if (skipIfNoDb()) return;
    // `minChars` nolga tushsa ham: `''.length >= 0` rost bo'lib,
    // faqat yulduz qo'ygan odam ham mukofot olardi.
    reviewSettings.getRewardRule.mockResolvedValue({
      code: 'REVIEW',
      amount: 15,
      isActive: true,
      countsForLeaderboard: false,
      dailyCap: null,
      capUnit: 'COUNT',
      params: { minChars: 0 },
    } as never);
    const created = await service.upsert(USERS.first, bookId, { rating: 5 });

    const result = await service.moderate(created.id, ADMIN, { status: ReviewStatus.APPROVED });

    expect(result.rewardGranted).toBe(false);
    expect(await acorns(USERS.first)).toBe(0);
  });

  it("faqat sabab o'zgarsa ham jurnalga yoziladi", async () => {
    if (skipIfNoDb()) return;
    const created = await service.upsert(USERS.first, bookId, { rating: 5, text: LONG_TEXT });
    await service.moderate(created.id, ADMIN, {
      status: ReviewStatus.REJECTED,
      reason: 'Birinchi sabab',
    });
    audit.record.mockClear();

    await service.moderate(created.id, ADMIN, {
      status: ReviewStatus.REJECTED,
      reason: 'Aniqlangan sabab',
    });

    // Holat o'zgarmadi, lekin sabab qayta yozildi — bu ham qaror.
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0][0]).toMatchObject({ reason: 'Aniqlangan sabab' });
  });

  it('avto-moderatsiya havolali sharhni darhol yashiradi', async () => {
    if (skipIfNoDb()) return;
    moderation.autoModeration = { enabled: true, hideLinks: true, hidePhoneNumbers: true };

    await service.upsert(USERS.first, bookId, {
      rating: 5,
      text: 'Arzon kitoblar bor: https://spam.uz',
    });

    const review = await reviewOf(USERS.first);
    expect(review.status).toBe(ReviewStatus.REJECTED);
    expect(review.auto_flags).toEqual(['LINK']);
    expect(review.moderation_reason).toBe('AUTO: LINK');
    expect(review.moderated_by_id).toBeNull();
    // Yashirilgan sharh bahoga kirmaydi.
    expect(await bookStats()).toMatchObject({ count: 0 });

    // Avto-rad ham jurnalda, lekin qaror egasi yo'q (§7.3).
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: null,
        action: 'REVIEW_REJECT',
        entityType: 'REVIEW',
        reason: 'AUTO: LINK',
      }),
    );
  });

  it('adminka ro‘yxati holat bo‘yicha filtrlanadi', async () => {
    if (skipIfNoDb()) return;
    const first = await service.upsert(USERS.first, bookId, { rating: 5, text: LONG_TEXT });
    await service.upsert(USERS.second, bookId, { rating: 3, text: LONG_TEXT });
    await service.moderate(first.id, ADMIN, { status: ReviewStatus.APPROVED });

    // `skip` — `PaginationDto` ning hisoblanadigan maydoni.
    const filter = Object.assign(new AdminReviewFilterDto(), {
      page: 1,
      limit: 50,
      bookId,
      status: ReviewStatus.APPROVED,
    });
    const list = await service.listAdmin(filter);

    expect(list.items.map((item) => item.id)).toEqual([first.id]);
    expect(list.items[0].userId).toBe(USERS.first);
    expect(list.items[0].moderatedBy?.id).toBe(ADMIN);
  });
});
