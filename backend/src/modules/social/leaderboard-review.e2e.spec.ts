import { DataSource } from 'typeorm';
import { REGIONS_DEFAULT } from '@modules/settings/defaults/regions.defaults';
import { config as loadEnv } from 'dotenv';
import { AcornLedger } from '@modules/gamification/acorn-ledger.entity';
import { PRIZES_DEFAULT } from '@modules/settings/defaults/prizes.defaults';
import { AdminLeaderboardService } from './admin-leaderboard.service';
import { AwardStatus, LeaderboardAward } from './leaderboard-award.entity';
import { LeaderboardAwardService } from './leaderboard-award.service';
import { Friendship } from './friendship.entity';
import { LeaderboardCloseService } from './leaderboard-close.service';
import { LeaderboardPeriodRow, LeaderboardPeriodStatus } from './leaderboard-period.entity';
import { LeaderboardWinner, WinnerStatus } from './leaderboard-winner.entity';
import { LeaderboardService } from './leaderboard.service';
import { parseLeaderboardRules } from './leaderboard-settings';
import { parsePrizeRules } from './prize-settings';
import { PrizesService } from './prizes.service';
import { AdminPeriodFilterDto, AdminWinnerFilterDto } from './dto/admin-leaderboard.dto';
import { User } from '@modules/users/entities/user.entity';

loadEnv();

/**
 * G'oliblarni ko'rib chiqish — haqiqiy bazada.
 *
 * Nega mock yetmaydi: o'rinlar qayta raqamlanishi, rad etilgan
 * g'olib o'rniga snapshotdan zaxira olinishi va davr yopilganda
 * nomzodlar yaratilishi — uchalasi ham ikki jadval orasidagi
 * kelishuv. Mock'da har biri alohida soxtalashtirilar va
 * "rad etsang pastdagi ko'tariladi" degan asosiy qoida umuman
 * sinalmasdi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const ADMIN = '00000000-0000-4000-8000-00000000d100';
const USERS = Array.from(
  { length: 12 },
  (_, i) => `00000000-0000-4000-8000-00000000d2${String(i).padStart(2, '0')}`,
);

const DAY = '2024-03-14';
const PERIOD_KEY = '2024-03';
const NOW = new Date('2024-04-10T07:00:00Z');

/** `regions` sozlamasi — standart ro'yxat bilan. */
const regionsStub = {
  all: async () => REGIONS_DEFAULT,
  selectable: async () => REGIONS_DEFAULT.filter((region) => region.isActive),
  find: async (code: string | null) =>
    REGIONS_DEFAULT.find((region) => region.code === code) ?? null,
  snapshotName: (region: { name: { uz: string } }) => region.name.uz,
};

describe("G'oliblarni ko'rib chiqish (baza bilan)", () => {
  let dataSource: DataSource;
  let close: LeaderboardCloseService;
  let review: AdminLeaderboardService;
  let awardsService: LeaderboardAwardService;
  let available = true;
  const suiteStart = new Date();

  const settings = {
    getLeaderboards: jest.fn(async () => parseLeaderboardRules(undefined)),
    getPrizes: jest.fn(async () => parsePrizeRules(PRIZES_DEFAULT)),
  };
  const audit = { record: jest.fn() };
  const ledger = { award: jest.fn(async () => ({ awarded: true, amount: 1000 })) };
  const celebrations = { emit: jest.fn(async () => null) };
  const subscriptions = {
    grantRewardDays: jest.fn(async () => ({ expiresAt: new Date('2027-01-01') })),
    getActive: jest.fn(async () => ({ expiresAt: new Date('2027-01-01') })),
  };
  const rewardGrants = { grantCatalogReward: jest.fn(async () => true) };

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

    for (const [index, id] of [ADMIN, ...USERS].entries()) {
      await dataSource.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
         VALUES ($1, $2, $3, 'USER', true, now(), now())
         ON CONFLICT DO NOTHING`,
        [id, `+99800000${String(300 + index)}`, `Sinov ${index}`],
      );
    }

    const prizes = new PrizesService(settings as never);
    const leaderboards = new LeaderboardService(
      dataSource.getRepository(AcornLedger),
      dataSource.getRepository(Friendship),
      settings as never,
      prizes,
      regionsStub as never,
    );
    awardsService = new LeaderboardAwardService(
      dataSource.getRepository(LeaderboardAward),
      dataSource,
      ledger as never,
      celebrations as never,
      subscriptions as never,
      rewardGrants as never,
      audit as never,
    );
    close = new LeaderboardCloseService(
      dataSource.getRepository(LeaderboardPeriodRow),
      dataSource,
      leaderboards,
      prizes,
      settings as never,
      awardsService,
      audit as never,
    );
    review = new AdminLeaderboardService(
      dataSource.getRepository(LeaderboardPeriodRow),
      dataSource.getRepository(LeaderboardWinner),
      settings as never,
      audit as never,
      dataSource,
      regionsStub as never,
      dataSource.getRepository(User),
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = ANY($1)', [
      [ADMIN, ...USERS],
    ]);
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [[ADMIN, ...USERS]]);
    await dataSource.destroy();
  });

  async function cleanup() {
    const ids = [ADMIN, ...USERS];
    await dataSource.query('DELETE FROM acorn_ledger WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM daily_activity WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM activity_sessions WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM leaderboard_periods WHERE created_at >= $1', [suiteStart]);
    await dataSource.query('DELETE FROM user_rewards WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM user_badges WHERE user_id = ANY($1)', [ids]);
  }

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
    // Sozlama har testda qayta tiklanadi: biror test o'zgartirib,
    // keyin yiqilsa (ya'ni tiklash satriga yetib bormasa), qolgan
    // testlar begona jadval bilan ishlab ketardi.
    settings.getPrizes.mockImplementation(async () => parsePrizeRules(PRIZES_DEFAULT));
    audit.record.mockClear();
    ledger.award.mockClear();
    celebrations.emit.mockClear();
    subscriptions.grantRewardDays.mockClear();
    rewardGrants.grantCatalogReward.mockClear();
  });

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  /** 12 ta foydalanuvchi: 1200, 1100, … ochko. */
  async function seedPeriod() {
    for (const [index, id] of USERS.entries()) {
      await dataSource.query(
        `INSERT INTO acorn_ledger
           (user_id, code, amount, idempotency_key, day_key, counts_for_leaderboard, created_at)
         VALUES ($1, 'ACTIVE_MINUTE', $2, $3, $4, true, now())`,
        [id, 1200 - index * 100, `REVIEW:${id}:${Math.random()}`, DAY],
      );
      await dataSource.query(
        `INSERT INTO daily_activity (user_id, day_key, valid_minutes, reading_seconds)
         VALUES ($1, $2, 30, 1800)
         ON CONFLICT (user_id, day_key) DO UPDATE SET valid_minutes = 30`,
        [id, DAY],
      );
    }
    await close.closeDue(NOW);
  }

  /** Xom qator: `query` snake_case qaytaradi. */
  async function monthPeriod(): Promise<any> {
    const [row] = await dataSource.query(
      `SELECT * FROM leaderboard_periods WHERE period = 'MONTH' AND period_key = $1`,
      [PERIOD_KEY],
    );
    return row;
  }

  function winnerFilter(over: Partial<AdminWinnerFilterDto> = {}): AdminWinnerFilterDto {
    return { page: 1, limit: 50, skip: 0, ...over } as AdminWinnerFilterDto;
  }

  it('davr yopilganda sovrinli o‘rinlar uchun nomzod yaratiladi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();

    const period = await monthPeriod();
    expect(period.status).toBe(LeaderboardPeriodStatus.IN_REVIEW);
    expect(period.requires_review).toBe(true);
    expect(period.review_deadline).not.toBeNull();
    // Jadval nusxasi saqlangan — shablon keyin o'zgarsa ham.
    expect(period.tiers).toHaveLength(4);

    const list = await review.winnerList(period.id, winnerFilter());
    // Oylik jadvalda eng katta sovrinli o'rin — 10.
    expect(list.meta.total).toBe(10);
    expect((list.items[0] as any).rank).toBe(1);
    expect((list.items[0] as any).points).toBe(1200);
  });

  it('nomzodda davr faolligi va bosqich ko‘rinadi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();

    const list = await review.winnerList(period.id, winnerFilter());
    const first = list.items[0] as any;

    expect(first).toMatchObject({ activeDays: 1, minutes: 30, status: 'PENDING' });
    expect(first.tier).toMatchObject({ rankFrom: 1, rankTo: 1 });
    // `FIRST_NAME_LAST_INITIAL`: "Sinov 1" → "Sinov 1."
    expect(first.user.displayName).toBe('Sinov 1.');
    expect(first.accountAgeDays).not.toBeNull();
  });

  it('rad etilganda pastdagilar ko‘tariladi va zaxira qo‘shiladi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();
    const before = await review.winnerList(period.id, winnerFilter());
    const first = before.items[0] as any;

    await review.reject(first.id, ADMIN, 'Avtoklikker tasdiqlandi');

    const after = await review.winnerList(period.id, winnerFilter());
    const rows = after.items as any[];
    // Rad etilgan o'rin olmaydi.
    expect(rows.find((row) => row.id === first.id).rank).toBeNull();
    // Ikkinchi o'rindagi birinchiga ko'tarildi.
    expect(rows.find((row) => row.snapshotRank === 2).rank).toBe(1);
    // Bo'shagan joyga 11-o'rindagi nomzod qo'shildi.
    expect(rows.some((row) => row.snapshotRank === 11)).toBe(true);
    expect(after.meta.total).toBe(11);
  });

  it('qarorni bekor qilish o‘rinlarni tiklaydi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();
    const first = (await review.winnerList(period.id, winnerFilter())).items[0] as any;

    await review.reject(first.id, ADMIN, 'Xato qaror edi');
    await review.reset(first.id, ADMIN, 'Tekshiruvdan keyin tiklandi');

    const rows = (await review.winnerList(period.id, winnerFilter())).items as any[];
    expect(rows.find((row) => row.id === first.id)).toMatchObject({
      rank: 1,
      status: 'PENDING',
      decidedBy: null,
    });
  });

  it('signalsiz nomzod izohsiz tasdiqlanadi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();
    const first = (await review.winnerList(period.id, winnerFilter())).items[0] as any;

    const updated: any = await review.approve(first.id, ADMIN, undefined);

    expect(updated.status).toBe('APPROVED');
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'LEADERBOARD_WINNER_APPROVE' }),
    );
  });

  it('signalli nomzodni izohsiz tasdiqlab bo‘lmaydi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();
    const first = (await review.winnerList(period.id, winnerFilter())).items[0] as any;

    // Davr ichidagi shubhali sessiya.
    await dataSource.query(
      `INSERT INTO activity_sessions
         (user_id, client_session_id, book_id, format, started_at, accepted_seconds, raw_seconds, flags)
       SELECT $1, $2, b.id, 'EBOOK', $3::timestamptz, 600, 600, ARRAY['ROUND_THE_CLOCK']
         FROM books b LIMIT 1`,
      [first.user.id, `review-${Math.random()}`, `${DAY}T10:00:00Z`],
    );

    await expect(review.approve(first.id, ADMIN, undefined)).rejects.toThrow(
      'social.winner_note_required',
    );
    const updated: any = await review.approve(first.id, ADMIN, 'Qo‘lda tekshirildi, haqiqiy');
    expect(updated.status).toBe('APPROVED');
  });

  it('takroriy qaror qabul qilinmaydi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();
    const first = (await review.winnerList(period.id, winnerFilter())).items[0] as any;

    await review.approve(first.id, ADMIN, undefined);

    await expect(review.approve(first.id, ADMIN, undefined)).rejects.toThrow(
      'social.winner_not_pending',
    );
  });

  it('e’lon qilingan davrda qaror qabul qilinmaydi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();
    const first = (await review.winnerList(period.id, winnerFilter())).items[0] as any;
    await dataSource.query(`UPDATE leaderboard_periods SET status = 'ANNOUNCED' WHERE id = $1`, [
      period.id,
    ]);

    await expect(review.approve(first.id, ADMIN, undefined)).rejects.toThrow(
      'social.period_not_in_review',
    );
  });

  it('ikki admin bir vaqtda bosganda bittasi xato oladi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();
    const first = (await review.winnerList(period.id, winnerFilter())).items[0] as any;

    const results = await Promise.allSettled([
      review.approve(first.id, ADMIN, undefined),
      review.reject(first.id, ADMIN, 'Shubhali faollik'),
    ]);

    // Biri o'tadi, ikkinchisi **aniq xato** oladi — jim
    // "muvaffaqiyatli" javob emas.
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(String(failed.reason)).toContain('social.winner_not_pending');

    // Audit faqat haqiqatan qo'llangan qaror uchun yoziladi.
    expect(audit.record).toHaveBeenCalledTimes(1);
  });

  it('bir vaqtdagi ikki rad etish zaxirani buzmaydi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();
    const rows = (await review.winnerList(period.id, winnerFilter())).items as any[];

    const results = await Promise.allSettled([
      review.reject(rows[2].id, ADMIN, 'Birinchi shubha'),
      review.reject(rows[6].id, ADMIN, 'Ikkinchi shubha'),
    ]);

    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    expect(audit.record).toHaveBeenCalledTimes(2);

    const after = (await review.winnerList(period.id, winnerFilter())).items as any[];
    const ids = after.map((row) => row.snapshotRank);
    // Har rad etishga bittadan zaxira: 10 ta o'rin uchun 12 ta
    // nomzod (2 tasi rad etilgan).
    expect(new Set(ids).size).toBe(ids.length);
    expect(after.filter((row) => row.rank !== null)).toHaveLength(10);
  });

  it('qarorni bekor qilganda ortiqcha zaxira olib tashlanadi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();
    const first = (await review.winnerList(period.id, winnerFilter())).items[0] as any;

    await review.reject(first.id, ADMIN, 'Shubhali faollik');
    expect((await review.winnerList(period.id, winnerFilter())).meta.total).toBe(11);

    await review.reset(first.id, ADMIN, 'Tekshiruvdan keyin tiklandi');

    // Zaxira endi ortiqcha — u `tier: null` bilan osilib
    // qolmasligi va hisoblarni buzmasligi kerak.
    const after = await review.winnerList(period.id, winnerFilter());
    expect(after.meta.total).toBe(10);
    expect((after.items as any[]).some((row) => row.snapshotRank === 11)).toBe(false);
  });

  it('sessiyalar soni signallar sonidan ko‘paymaydi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();
    const first = (await review.winnerList(period.id, winnerFilter())).items[0] as any;

    // Bitta sessiya, ikkita signal.
    await dataSource.query(
      `INSERT INTO activity_sessions
         (user_id, client_session_id, book_id, format, started_at, accepted_seconds, raw_seconds, flags)
       SELECT $1, $2, b.id, 'EBOOK', $3::timestamptz, 600, 600,
              ARRAY['ROUND_THE_CLOCK', 'FAST_PAGE_TURNS']
         FROM books b LIMIT 1`,
      [first.user.id, `count-${Math.random()}`, `${DAY}T10:00:00Z`],
    );

    const row = (await review.winnerList(period.id, winnerFilter())).items[0] as any;
    expect(row.sessions).toBe(1);
    expect(row.flags).toHaveLength(2);
  });

  it('ko‘rib chiqilmaydigan jadval avtomatik e’lon qilinadi', async () => {
    if (skipIfNoDb()) return;
    settings.getPrizes.mockImplementation(async () =>
      parsePrizeRules({
        tables: [
          {
            ...PRIZES_DEFAULT.tables.find((t) => t.period === 'MONTH'),
            requiresReview: false,
          },
        ],
      }),
    );

    await seedPeriod();
    const period = await monthPeriod();

    // Davr `CLOSED` bo'lib qolsa, nomzodni hal qilib bo'lmasdi va
    // sovrin abadiy berilmasdi — shuning uchun yopilishi bilan
    // tizim o'zi e'lon qiladi.
    expect(period.status).toBe(LeaderboardPeriodStatus.ANNOUNCED);
    expect(period.announced_by).toBeNull();
    expect(period.review_deadline).toBeNull();

    // Nomzodlar bu yo'lda ham yoziladi (adminka ro'yxati bitta
    // manbadan o'qiydi), lekin hammasi darhol tasdiqlangan.
    const winners = await review.winnerList(period.id, winnerFilter());
    expect(winners.meta.total).toBe(10);
    expect((winners.items as any[]).every((row) => row.status === WinnerStatus.APPROVED)).toBe(
      true,
    );

    const awards = await dataSource.query(
      `SELECT user_id, rank FROM leaderboard_awards WHERE period_id = $1 ORDER BY rank`,
      [period.id],
    );
    expect(awards.length).toBeGreaterThan(0);
    expect(awards[0]).toEqual({ user_id: USERS[0], rank: 1 });
  });

  it('davrlar ro‘yxatida hisoblar ko‘rinadi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();
    const first = (await review.winnerList(period.id, winnerFilter())).items[0] as any;
    await review.reject(first.id, ADMIN, 'Shubhali faollik');

    const list = await review.periodList({
      page: 1,
      limit: 20,
      skip: 0,
      period: 'MONTH',
    } as AdminPeriodFilterDto);
    const row = (list.items as any[]).find((item) => item.periodKey === PERIOD_KEY);

    expect(row.counts).toMatchObject({ candidates: 11, rejected: 1, pending: 10 });
    expect(row.status).toBe('IN_REVIEW');
  });

  it('`flagged` filtri faqat signallilarni qoldiradi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    const period = await monthPeriod();

    expect((await review.winnerList(period.id, winnerFilter({ flagged: true }))).meta.total).toBe(
      0,
    );
    expect(
      (await review.winnerList(period.id, winnerFilter({ status: WinnerStatus.PENDING }))).meta
        .total,
    ).toBe(10);
  });

  describe("e'lon qilish va sovg'ani olish", () => {
    it('tasdiqlangan g‘oliblarga sovrin yoziladi va avtomatik qismi beriladi', async () => {
      if (skipIfNoDb()) return;
      await seedPeriod();
      const period = await monthPeriod();

      const result = await awardsService.announce(period.id, ADMIN, true);

      // 10 ta nomzod, 1–10 o'rinlar sovrinli.
      expect(result).toMatchObject({ approvedNow: 10, awardsCreated: 10, notified: 10 });

      const [after] = await dataSource.query(
        `SELECT status, announced_by FROM leaderboard_periods WHERE id = $1`,
        [period.id],
      );
      expect(after.status).toBe('ANNOUNCED');
      expect(after.announced_by).toBe(ADMIN);

      // 1-o'rin: obuna + jismoniy sovg'a — ikkalasi ham claim'da.
      const first = await awardsService.listMine(USERS[0], true);
      expect(first[0]).toMatchObject({ rank: 1, status: 'PENDING_CLAIM', scope: 'global' });
      expect(first[0].rewards.length).toBeGreaterThan(0);

      // Nishon va bonus yong'oq **darhol**: 2-o'rinda nishon,
      // 4–10 o'rinlarda 1000 yong'oq.
      const badges = await dataSource.query(`SELECT code FROM user_badges WHERE user_id = $1`, [
        USERS[1],
      ]);
      expect(badges.map((row: any) => row.code)).toContain('MONTH_SILVER');
      expect(ledger.award).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'LEADERBOARD_PRIZE', countsForLeaderboard: false }),
        expect.anything(),
      );
      expect(celebrations.emit).toHaveBeenCalledTimes(10);
    });

    it('signalli nomzod qolsa e’lon qilinmaydi', async () => {
      if (skipIfNoDb()) return;
      await seedPeriod();
      const period = await monthPeriod();
      await dataSource.query(
        `INSERT INTO activity_sessions
           (user_id, client_session_id, book_id, format, started_at, accepted_seconds, raw_seconds, flags)
         SELECT $1, $2, b.id, 'EBOOK', $3::timestamptz, 600, 600, ARRAY['ROUND_THE_CLOCK']
           FROM books b LIMIT 1`,
        [USERS[0], `ann-${Math.random()}`, `${DAY}T10:00:00Z`],
      );

      await expect(awardsService.announce(period.id, ADMIN, true)).rejects.toThrow(
        'social.flagged_winner_pending',
      );
    });

    it('takroriy e’lon rad etiladi', async () => {
      if (skipIfNoDb()) return;
      await seedPeriod();
      const period = await monthPeriod();
      await awardsService.announce(period.id, ADMIN, true);

      await expect(awardsService.announce(period.id, ADMIN, true)).rejects.toThrow(
        'social.period_not_in_review',
      );
    });

    it('rad etilgan g‘olibga sovrin berilmaydi', async () => {
      if (skipIfNoDb()) return;
      await seedPeriod();
      const period = await monthPeriod();
      const first = (await review.winnerList(period.id, winnerFilter())).items[0] as any;
      await review.reject(first.id, ADMIN, 'Avtoklikker tasdiqlandi');

      await awardsService.announce(period.id, ADMIN, true);

      expect(await awardsService.listMine(USERS[0], false)).toHaveLength(0);
      // Ikkinchi o'rindagi birinchi sovrinni oldi.
      const promoted = await awardsService.listMine(USERS[1], false);
      expect(promoted[0]).toMatchObject({ rank: 1 });
    });

    it("sovg'ani olish obunani beradi va jismoniyni navbatga qo'yadi", async () => {
      if (skipIfNoDb()) return;
      await seedPeriod();
      const period = await monthPeriod();
      await awardsService.announce(period.id, ADMIN, true);
      const award = (await awardsService.listMine(USERS[0], true))[0];

      const claimed = await awardsService.claim(USERS[0], award.id);

      expect(claimed.status).toBe(AwardStatus.CLAIMED);
      expect(claimed.subscription).toMatchObject({ tier: 'GOLD' });
      expect(subscriptions.grantRewardDays).toHaveBeenCalledWith(
        USERS[0],
        'GOLD',
        365,
        expect.anything(),
      );

      const items = await dataSource.query(
        `SELECT type, status, source FROM user_rewards WHERE user_id = $1`,
        [USERS[0]],
      );
      expect(items).toContainEqual(
        expect.objectContaining({
          type: 'PHYSICAL_ITEM',
          status: 'PENDING_FULFILLMENT',
          source: 'PRIZE',
        }),
      );
    });

    it('takroriy olish obunani ikki marta bermaydi', async () => {
      if (skipIfNoDb()) return;
      await seedPeriod();
      const period = await monthPeriod();
      await awardsService.announce(period.id, ADMIN, true);
      const award = (await awardsService.listMine(USERS[0], true))[0];

      await awardsService.claim(USERS[0], award.id);
      subscriptions.grantRewardDays.mockClear();
      const again = await awardsService.claim(USERS[0], award.id);

      expect(again.status).toBe(AwardStatus.CLAIMED);
      expect(subscriptions.grantRewardDays).not.toHaveBeenCalled();
    });

    it("boshqa odamning sovrinini olib bo'lmaydi", async () => {
      if (skipIfNoDb()) return;
      await seedPeriod();
      const period = await monthPeriod();
      await awardsService.announce(period.id, ADMIN, true);
      const award = (await awardsService.listMine(USERS[0], true))[0];

      await expect(awardsService.claim(USERS[1], award.id)).rejects.toThrow(
        'social.award_not_found',
      );
    });

    it("qarorsiz sovrinli o'rin bo'lsa `approvePending: false` e'lon qilmaydi", async () => {
      if (skipIfNoDb()) return;
      await seedPeriod();
      const period = await monthPeriod();

      // 1-o'rin hamon `PENDING` — e'londan keyin unga qaror
      // qabul qilib bo'lmaydi, ya'ni sovrin yo'qolardi.
      await expect(awardsService.announce(period.id, ADMIN, false)).rejects.toThrow(
        'social.pending_winner_blocks_announce',
      );
    });

    it('hammasi rad etilgan davr ham yopiladi', async () => {
      if (skipIfNoDb()) return;
      await seedPeriod();
      const period = await monthPeriod();
      // Har rad etish zaxira qo'shadi — hammasi tugaguncha.
      for (let guard = 0; guard < 30; guard += 1) {
        const pending = (
          (await review.winnerList(period.id, winnerFilter())).items as any[]
        ).filter((row) => row.status === 'PENDING');
        if (!pending.length) break;
        await review.reject(pending[0].id, ADMIN, 'Avtoklikker tasdiqlandi');
      }

      const result = await awardsService.announce(period.id, ADMIN, true);

      expect(result.awardsCreated).toBe(0);
      const [after] = await dataSource.query(
        `SELECT status FROM leaderboard_periods WHERE id = $1`,
        [period.id],
      );
      // Aks holda davr abadiy `IN_REVIEW` bo'lib qolardi.
      expect(after.status).toBe('ANNOUNCED');
    });

    it('`REWARD_REF` katalog orqali beriladi, jismoniy deb yozilmaydi', async () => {
      if (skipIfNoDb()) return;
      settings.getPrizes.mockImplementation(async () =>
        parsePrizeRules({
          tables: [
            {
              scope: 'GLOBAL',
              period: 'MONTH',
              isEnabled: true,
              requiresReview: true,
              title: { uz: 'Test' },
              tiers: [
                {
                  rankFrom: 1,
                  rankTo: 1,
                  kind: 'BOOK',
                  title: { uz: 'Katalogdagi sovg‘a' },
                  rewards: [{ type: 'REWARD_REF', rewardCode: 'FREEZE_3' }],
                },
              ],
            },
          ],
        }),
      );
      await seedPeriod();
      const period = await monthPeriod();
      await awardsService.announce(period.id, ADMIN, true);
      const award = (await awardsService.listMine(USERS[0], true))[0];

      await awardsService.claim(USERS[0], award.id);

      // Katalog yo'li: muzlatgich jismoniy sovg'a sifatida
      // operator navbatiga tushib ketmasin.
      expect(rewardGrants.grantCatalogReward).toHaveBeenCalledWith(
        expect.anything(),
        USERS[0],
        'FREEZE_3',
        expect.any(String),
        'PRIZE',
        expect.any(String),
      );
      const items = await dataSource.query(`SELECT type FROM user_rewards WHERE user_id = $1`, [
        USERS[0],
      ]);
      expect(items).toHaveLength(0);

      settings.getPrizes.mockImplementation(async () => parsePrizeRules(PRIZES_DEFAULT));
    });

    it("e'lon audit jurnaliga yoziladi", async () => {
      if (skipIfNoDb()) return;
      await seedPeriod();
      const period = await monthPeriod();

      await awardsService.announce(period.id, ADMIN, true);

      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LEADERBOARD_ANNOUNCE',
          entityType: 'LEADERBOARD_PERIOD',
          actorId: ADMIN,
        }),
      );
    });

    it('`topN` bosqichi yuqori o‘rinlarga ham qo‘shiladi', async () => {
      if (skipIfNoDb()) return;
      settings.getPrizes.mockImplementation(async () =>
        parsePrizeRules({
          tables: [
            {
              scope: 'GLOBAL',
              period: 'MONTH',
              isEnabled: true,
              requiresReview: true,
              title: { uz: 'Test' },
              tiers: [
                {
                  rankFrom: 1,
                  rankTo: 1,
                  kind: 'GOLD',
                  title: { uz: 'Birinchi' },
                  rewards: [{ type: 'ACORN_BONUS', amount: 500 }],
                },
                {
                  topN: 3,
                  kind: 'BADGE',
                  title: { uz: 'Top 3' },
                  rewards: [{ type: 'BADGE', badgeCode: 'MONTH_SILVER' }],
                },
              ],
            },
          ],
        }),
      );
      await seedPeriod();
      const period = await monthPeriod();
      await awardsService.announce(period.id, ADMIN, true);

      // 1-o'rin ikkala bosqichni ham oladi.
      expect((await awardsService.listMine(USERS[0], false))[0].rewards).toHaveLength(2);
      // 3-o'rin faqat `topN` ni.
      expect((await awardsService.listMine(USERS[2], false))[0].rewards).toHaveLength(1);
      // 4-o'rinda sovrin yo'q.
      expect(await awardsService.listMine(USERS[3], false)).toHaveLength(0);

      settings.getPrizes.mockImplementation(async () => parsePrizeRules(PRIZES_DEFAULT));
    });
  });
});
