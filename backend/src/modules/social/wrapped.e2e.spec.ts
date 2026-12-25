import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { WrappedReport } from './wrapped-report.entity';
import { User } from '@modules/users/entities/user.entity';
import { WrappedRun } from './wrapped-run.entity';
import { AdminWrappedService } from './admin-wrapped.service';
import { WrappedService } from './wrapped.service';
import { parseWrappedRules } from './wrapped-settings';

loadEnv();

/**
 * Yil yakuni — haqiqiy bazada.
 *
 * Nega mock yetmaydi: butun hisob SQL ichida (kunlik
 * yig'indilar, sessiyalar bo'yicha eng uzoq kitob, turkum,
 * ketma-ket kunlar oynasi va persentil). Mock bularning
 * hammasini soxtalashtirar va, masalan, "eng uzun seriya"
 * oynaviy funksiyasini umuman tekshirmasdi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USERS = {
  main: '00000000-0000-4000-8000-00000000f101',
  other: '00000000-0000-4000-8000-00000000f102',
};
const YEAR = 2024;

/** Kitobda turkum bo'lmasa shu yaratiladi (oxirida o'chiriladi). */
const FIXTURE_CATEGORY = '00000000-0000-4000-8000-0000000cc0a1';

describe('Yil yakuni (baza bilan)', () => {
  let dataSource: DataSource;
  let service: WrappedService;
  let available = true;
  let bookId: string;
  let categoryId: string | null = null;
  /** Turkumni shu test yaratdimi — faqat o'shanda o'chiradi. */
  let ownsCategory = false;

  const settings = {
    getWrapped: jest.fn(async () =>
      parseWrappedRules({
        year: YEAR,
        availableFrom: `${YEAR}-12-20`,
        availableUntil: `${YEAR + 1}-01-31`,
        minActivityMinutes: 60,
      }),
    ),
  };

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

    for (const [index, id] of Object.values(USERS).entries()) {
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
    bookId = book?.id;
    const [category] = await dataSource.query(
      `SELECT "categoriesId" FROM book_categories WHERE "booksId" = $1 LIMIT 1`,
      [bookId],
    );
    categoryId = category?.categoriesId ?? null;

    // Kitobga turkum biriktirilmagan bo'lsa — **o'zimiz**
    // biriktiramiz. Aks holda "sevimli turkum" testi jimgina
    // o'tkazib yuborilar va yashil natijada ko'rinmasdi.
    if (!categoryId && bookId) {
      await dataSource.query(
        `INSERT INTO categories (id, name) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO NOTHING`,
        [FIXTURE_CATEGORY, JSON.stringify({ uz: 'Sinov turkum' })],
      );
      await dataSource.query(
        `INSERT INTO book_categories ("booksId", "categoriesId") VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [bookId, FIXTURE_CATEGORY],
      );
      categoryId = FIXTURE_CATEGORY;
      ownsCategory = true;
    }

    service = new WrappedService(
      dataSource.getRepository(WrappedReport),
      settings as never,
      // `yearlyChallenge.startDate` — eski (v1) o'qishlar
      // chegarasi. Testda `null`: faqat ledger sanaladi.
      { getYearlyChallenge: async () => ({ startDate: null }) } as never,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [Object.values(USERS)]);
    if (ownsCategory) {
      await dataSource.query('DELETE FROM book_categories WHERE "categoriesId" = $1', [
        FIXTURE_CATEGORY,
      ]);
      await dataSource.query('DELETE FROM categories WHERE id = $1', [FIXTURE_CATEGORY]);
    }
    await dataSource.destroy();
  });

  async function cleanup() {
    const ids = Object.values(USERS);
    await dataSource.query('DELETE FROM wrapped_reports WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM daily_activity WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM activity_sessions WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM acorn_ledger WHERE user_id = ANY($1)', [ids]);
  }

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
  });

  /** Oyna ochiq paytdagi moment (soxta taymer pg drayverini to'xtatadi). */
  const OPEN = new Date(`${YEAR}-12-25T10:00:00Z`);

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  async function day(userId: string, dayKey: string, minutes: number, goalMet = true) {
    await dataSource.query(
      `INSERT INTO daily_activity
         (user_id, day_key, valid_minutes, reading_seconds, pages, goal_met)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id, day_key) DO UPDATE SET valid_minutes = EXCLUDED.valid_minutes`,
      [userId, dayKey, minutes, minutes * 60, minutes * 2, goalMet],
    );
  }

  async function session(userId: string, startedAt: string, seconds: number) {
    await dataSource.query(
      `INSERT INTO activity_sessions
         (user_id, client_session_id, book_id, format, started_at, accepted_seconds, raw_seconds)
       VALUES ($1, $2, $3, 'EBOOK', $4::timestamptz, $5, $5)`,
      [userId, `wrapped-${Math.random()}`, bookId, startedAt, seconds],
    );
  }

  async function finishedBook(userId: string, dayKey: string) {
    await dataSource.query(
      `INSERT INTO acorn_ledger
         (user_id, code, amount, idempotency_key, day_key, counts_for_leaderboard, created_at)
       VALUES ($1, 'BOOK_FINISHED', 50, $2, $3, true, now())`,
      // Kalit shakli haqiqiysidek: `BOOK:{user}:{book}`.
      [userId, `BOOK:${userId}:${Math.random()}`, dayKey],
    );
  }

  it('oyna yopiq bo‘lsa 200 va `available: false`', async () => {
    if (skipIfNoDb()) return;
    const view = await service.view(USERS.main, undefined, new Date(`${YEAR}-11-01T10:00:00Z`));

    expect(view).toEqual({
      year: YEAR,
      available: false,
      availableFrom: `${YEAR}-12-20`,
      reason: 'WINDOW',
    });
  });

  it('faollik yetmasa ham `available: false`', async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 10);

    expect((await service.view(USERS.main, undefined, OPEN)).available).toBe(false);
  });

  it('statistika yig‘iladi', async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 120);
    await day(USERS.main, `${YEAR}-03-02`, 60);
    await finishedBook(USERS.main, `${YEAR}-03-02`);
    await finishedBook(USERS.main, `${YEAR}-04-02`);
    await session(USERS.main, `${YEAR}-03-01T10:00:00Z`, 7200);
    await session(USERS.main, `${YEAR}-03-02T10:00:00Z`, 3600);

    const view = await service.view(USERS.main, undefined, OPEN);

    expect(view).toMatchObject({
      available: true,
      booksFinished: 2,
      pages: 360,
      hours: 3,
      longestStreak: 2,
    });
    expect(view.longestBook).toMatchObject({ bookId, hours: 3, days: 2 });
    expect(view.cards?.length).toBeGreaterThan(0);
  });

  it('sevimli turkum vaqt bo‘yicha tanlanadi', async () => {
    if (skipIfNoDb()) return;
    if (!categoryId) {
      console.warn('Kitobda turkum yo‘q — test o‘tkazib yuborildi.');
      return;
    }
    await day(USERS.main, `${YEAR}-03-01`, 120);
    await session(USERS.main, `${YEAR}-03-01T10:00:00Z`, 7200);

    const view = await service.view(USERS.main, undefined, OPEN);

    expect(view.favoriteCategory?.id).toBe(categoryId);
  });

  it('nashrdan olingan kitob yakunda ko‘rinmaydi', async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 120);
    await session(USERS.main, `${YEAR}-03-01T10:00:00Z`, 7200);
    await service.view(USERS.main, undefined, OPEN);

    // Admin kitobni nashrdan oldi — yakun kartasi ulashish
    // uchun, ya'ni nomi tashqariga chiqib ketmasligi kerak.
    await dataSource.query(`UPDATE books SET status = 'DRAFT' WHERE id = $1`, [bookId]);
    try {
      const view = await service.view(USERS.main, undefined, OPEN);
      expect(view.longestBook).toBeNull();
      expect(view.favoriteCategory).toBeNull();
    } finally {
      await dataSource.query(`UPDATE books SET status = 'PUBLISHED' WHERE id = $1`, [bookId]);
    }
  });

  it('bekor qilingan "kitob tugatildi" sanalmaydi', async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 120);
    const [row] = await dataSource.query(
      `INSERT INTO acorn_ledger
         (user_id, code, amount, idempotency_key, day_key, counts_for_leaderboard, created_at)
       VALUES ($1, 'BOOK_FINISHED', 50, $2, $3, true, now())
       RETURNING id`,
      [USERS.main, `BOOK:${USERS.main}:${bookId}`, `${YEAR}-03-01`],
    );
    // Anti-cheat bekor qildi.
    await dataSource.query(
      `INSERT INTO acorn_ledger
         (user_id, code, amount, idempotency_key, day_key, counts_for_leaderboard,
          reverses_id, created_at)
       VALUES ($1, 'SESSION_REVERSAL', -50, $2, $3, true, $4, now())`,
      [USERS.main, `REV:${row.id}`, `${YEAR}-03-01`, row.id],
    );

    expect((await service.view(USERS.main, undefined, OPEN)).booksFinished).toBe(0);
  });

  it('bir kitob ikki marta sanalmaydi', async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 120);
    for (const suffix of ['a', 'b']) {
      await dataSource.query(
        `INSERT INTO acorn_ledger
           (user_id, code, amount, idempotency_key, day_key, counts_for_leaderboard, created_at)
         VALUES ($1, 'BOOK_FINISHED', 50, $2, $3, true, now())`,
        [USERS.main, `BOOK:${USERS.main}:${bookId}:${suffix}`, `${YEAR}-03-01`],
      );
    }

    expect((await service.view(USERS.main, undefined, OPEN)).booksFinished).toBe(1);
  });

  it('boshqa yilning ma’lumoti kirmaydi', async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 120);
    await day(USERS.main, `${YEAR - 1}-03-01`, 600);
    await finishedBook(USERS.main, `${YEAR - 1}-03-01`);

    const view = await service.view(USERS.main, undefined, OPEN);

    expect(view.booksFinished).toBe(0);
    expect(view.hours).toBe(2);
  });

  it('eng uzun seriya uzilishni hisobga oladi', async () => {
    if (skipIfNoDb()) return;
    // 3 kun ketma-ket, tanaffus, keyin 2 kun.
    for (const d of ['05-01', '05-02', '05-03', '05-10', '05-11']) {
      await day(USERS.main, `${YEAR}-${d}`, 30);
    }
    // Maqsad bajarilmagan kun zanjirga kirmaydi.
    await day(USERS.main, `${YEAR}-05-04`, 5, false);

    expect((await service.view(USERS.main, undefined, OPEN)).longestStreak).toBe(3);
  });

  it('yil tugagandan keyingi kesh yakuniy', async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 120);
    const afterYear = new Date(`${YEAR + 1}-01-15T10:00:00Z`);
    await service.view(USERS.main, undefined, afterYear);
    await day(USERS.main, `${YEAR}-03-02`, 600);

    // `computed_at` haqiqiy `now()` — ya'ni yil tugaganidan
    // keyin; yakuniy yozuv qayta hisoblanmaydi.
    expect((await service.view(USERS.main, undefined, afterYear)).hours).toBe(2);
  });

  it('yil tugashidan oldingi kesh eskiradi', async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 120);
    await service.view(USERS.main, undefined, OPEN);
    await day(USERS.main, `${YEAR}-03-02`, 600);

    // Oyna 20-dekabrda ochiladi, ya'ni yil tugashidan oldin:
    // o'sha paytdagi raqamlar to'liq emas va muzlab qolmasligi
    // kerak.
    // Oyna ochilgan kundan keyingi, lekin TTL dan eski moment.
    await dataSource.query(
      `UPDATE wrapped_reports SET computed_at = $3::timestamptz
        WHERE user_id = $1 AND year = $2`,
      [USERS.main, YEAR, `${YEAR}-12-21T00:00:00Z`],
    );

    expect((await service.view(USERS.main, undefined, OPEN)).hours).toBe(12);
  });

  it('persentil faollik manbasidan hisoblanadi', async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 600);
    await day(USERS.other, `${YEAR}-03-01`, 60);

    // Maxraj `wrapped_reports` dan olinganda birinchi
    // hisoblangan odam "eng faol 100%" bo'lib chiqardi.
    const top = await service.view(USERS.main, undefined, OPEN);
    expect(top.topPercent).toBe(50);
  });

  it("partiyali shkala SQL yo'li bilan bir xil foiz beradi", async () => {
    if (skipIfNoDb()) return;
    // `compute` ikki yo'ldan yuradi: bittalab chaqirilganda SQL
    // maxrajni o'zi so'raydi, partiyali yurishda esa shkala bir
    // marta yuklanadi. Ikkisi ajralib ketsa, bir xil ma'lumotda
    // foiz qayta hisoblashdan keyin o'zgarib ketardi.
    await day(USERS.main, `${YEAR}-03-01`, 600);
    await day(USERS.other, `${YEAR}-03-01`, 60);

    const viaSql = await service.compute(USERS.main, YEAR);
    const sqlPercent = (viaSql.payload as { topPercent: number | null }).topPercent;

    // `recompute` chaqirilmaydi: u shu yilda faol **hamma**
    // foydalanuvchining hisobotini qayta yozardi, cleanup esa faqat
    // ikki fixture'ni o'chiradi — haqiqiy ma'lumotli bazada test
    // o'zidan keyin begona qatorlarni o'zgartirib ketardi.
    const scale = await service.loadPercentileScale(`${YEAR}-01-01`, `${YEAR}-12-31`);
    const viaScale = await service.compute(USERS.main, YEAR, scale);
    const scalePercent = (viaScale.payload as { topPercent: number | null }).topPercent;

    expect(sqlPercent).toBe(50);
    expect(scalePercent).toBe(sqlPercent);
  });

  it("yolg'iz faol foydalanuvchi ham 100% bo'lib qolmaydi", async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 600);

    expect((await service.view(USERS.main, undefined, OPEN)).topPercent).toBe(100);
  });

  it('oldindan hisoblash keshni to‘ldiradi', async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 120);

    // Oyna ochiq — ish bajariladi.
    expect(await service.precompute()).toBeGreaterThanOrEqual(1);
    const [row] = await dataSource.query(
      `SELECT minutes FROM wrapped_reports WHERE user_id = $1 AND year = $2`,
      [USERS.main, YEAR],
    );
    expect(row.minutes).toBe(120);

    // Ikkinchi yurishda qayta hisoblamaydi.
    expect(await service.precompute()).toBe(0);
  });

  it('boshqa yil so‘ralsa oyna yopiq', async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 120);

    expect((await service.view(USERS.main, YEAR - 1, OPEN)).available).toBe(false);
  });

  it("javobda nega ko'rinmaganining sababi bo'ladi", async () => {
    if (skipIfNoDb()) return;
    await day(USERS.main, `${YEAR}-03-01`, 10);

    // Oyna yopiq.
    expect(
      (await service.view(USERS.main, undefined, new Date(`${YEAR}-11-01T10:00:00Z`))).reason,
    ).toBe('WINDOW');
    // Oyna ochiq, lekin faollik yetmagan — ilova o'tib ketgan
    // sanani "20-dekabrda ochiladi" deb ko'rsatmasin.
    expect((await service.view(USERS.main, undefined, OPEN)).reason).toBe('ACTIVITY');
  });

  describe('adminning qayta hisoblashi (§11)', () => {
    let admin: AdminWrappedService;
    const queue = { add: jest.fn() };
    const audit = { record: jest.fn() };
    const ADMIN_ID = '00000000-0000-4000-8000-00000000f1a1';

    beforeEach(async () => {
      if (!available) return;
      queue.add.mockClear();
      audit.record.mockClear();
      await dataSource.query('DELETE FROM wrapped_runs WHERE year = $1', [YEAR]);
      await dataSource.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
         VALUES ($1, '+998000011001', 'Admin', 'ADMIN', true, now(), now())
         ON CONFLICT (id) DO NOTHING`,
        [ADMIN_ID],
      );

      admin = new AdminWrappedService(
        dataSource.getRepository(WrappedRun),
        dataSource.getRepository(User),
        queue as never,
        service,
        settings as never,
        audit as never,
      );
    });

    afterAll(async () => {
      if (!dataSource?.isInitialized) return;
      await dataSource.query('DELETE FROM wrapped_runs WHERE year = $1', [YEAR]);
      await dataSource.query('DELETE FROM users WHERE id = $1', [ADMIN_ID]);
    });

    it('hech hisoblanmagan yilda raqamlar `null`', async () => {
      if (skipIfNoDb()) return;
      await dataSource.query('DELETE FROM wrapped_reports WHERE year = $1', [YEAR]);

      const status = await admin.status(YEAR);

      // `404` emas: panel buni "hali ishga tushirilmagan" deb
      // ko'rsatadi.
      expect(status).toMatchObject({
        state: 'IDLE',
        computedUsers: null,
        eligibleUsers: null,
        lastRunAt: null,
      });
    });

    it('qayta hisoblash navbatga tushadi va jurnalga yoziladi', async () => {
      if (skipIfNoDb()) return;
      const status = await admin.enqueue(YEAR, ADMIN_ID);

      expect(status.state).toBe('QUEUED');
      expect(status.lastRunBy).toBe('Admin');
      expect(queue.add.mock.calls[0][2].jobId).toBe(`wrapped-${YEAR}`);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'WRAPPED_RECOMPUTE', actorId: ADMIN_ID }),
      );
    });

    it('ketayotgan hisoblash ustiga ikkinchisi qo‘yilmaydi', async () => {
      if (skipIfNoDb()) return;
      await admin.enqueue(YEAR, ADMIN_ID);

      await expect(admin.enqueue(YEAR, ADMIN_ID)).rejects.toThrow('social.wrapped_already_running');
    });

    it('yiqilib qolgan `RUNNING` qayta ishga tushirishni to‘smaydi', async () => {
      if (skipIfNoDb()) return;
      // Jarayon yurish o'rtasida yiqilsa (deploy, OOM), qator
      // `RUNNING` da qolib ketar va o'sha yilni boshqa hech
      // qachon qayta hisoblab bo'lmasdi.
      await dataSource.query(
        `INSERT INTO wrapped_runs (year, state, updated_at)
         VALUES ($1, 'RUNNING', now() - interval '7 hours')
         ON CONFLICT (year) DO UPDATE
            SET state = 'RUNNING', updated_at = now() - interval '7 hours'`,
        [YEAR],
      );

      const status = await admin.enqueue(YEAR, ADMIN_ID);
      expect(status.state).toBe('QUEUED');
    });

    it('navbatga tushmagan `QUEUED` ham abadiy to‘smaydi', async () => {
      if (skipIfNoDb()) return;
      // `queue.add` xato bergan bo'lsa (Redis uzilgan) qator
      // `QUEUED` da qolib ketar va o'sha yil abadiy
      // bloklanardi.
      await dataSource.query(
        `INSERT INTO wrapped_runs (year, state, updated_at)
         VALUES ($1, 'QUEUED', now() - interval '20 minutes')
         ON CONFLICT (year) DO UPDATE
            SET state = 'QUEUED', updated_at = now() - interval '20 minutes'`,
        [YEAR],
      );

      const status = await admin.enqueue(YEAR, ADMIN_ID);
      expect(status.state).toBe('QUEUED');
    });

    it('navbat xatosi holatni `FAILED` qiladi', async () => {
      if (skipIfNoDb()) return;
      queue.add.mockRejectedValueOnce(new Error('Redis uzildi') as never);

      await expect(admin.enqueue(YEAR, ADMIN_ID)).rejects.toThrow('Redis uzildi');

      // Qator `QUEUED` da qolib ketmasin.
      const status = await admin.status(YEAR);
      expect(status.state).toBe('FAILED');
      expect(status.error).toContain('Redis uzildi');
    });

    it('endigina boshlangan `RUNNING` to‘sadi', async () => {
      if (skipIfNoDb()) return;
      await dataSource.query(
        `INSERT INTO wrapped_runs (year, state, updated_at)
         VALUES ($1, 'RUNNING', now())
         ON CONFLICT (year) DO UPDATE SET state = 'RUNNING', updated_at = now()`,
        [YEAR],
      );

      await expect(admin.enqueue(YEAR, ADMIN_ID)).rejects.toThrow('social.wrapped_already_running');
    });

    it('yurish tugaganda holat `IDLE` va hisob yoziladi', async () => {
      if (skipIfNoDb()) return;
      await day(USERS.main, `${YEAR}-05-10`, 40);
      await admin.enqueue(YEAR, ADMIN_ID);

      await admin.run(YEAR);

      const status = await admin.status(YEAR);
      expect(status.state).toBe('IDLE');
      expect(status.lastRunAt).not.toBeNull();
      expect(status.error).toBeNull();
      expect(status.computedUsers).toBeGreaterThan(0);
    });

    it('xato holatda saqlanadi — panel uni ko‘rsatadi', async () => {
      if (skipIfNoDb()) return;
      await admin.enqueue(YEAR, ADMIN_ID);
      jest.spyOn(service, 'recompute').mockRejectedValueOnce(new Error('baza yiqildi'));

      await admin.run(YEAR);

      const status = await admin.status(YEAR);
      expect(status.state).toBe('FAILED');
      expect(status.error).toContain('baza yiqildi');
    });
  });
});
