import { DataSource } from 'typeorm';
import { REGIONS_DEFAULT } from '@modules/settings/defaults/regions.defaults';
import { config as loadEnv } from 'dotenv';
import { AcornLedger } from '@modules/gamification/acorn-ledger.entity';
import { AcornLedgerService } from '@modules/gamification/acorn-ledger.service';
import { AcornCode } from '@modules/gamification/acorn-code.enum';
import { LevelService } from '@modules/gamification/level.service';
import { shiftDayKey, toDayKey } from '@modules/gamification/day-key';
import { Friendship } from './friendship.entity';
import { LeaderboardCloseService } from './leaderboard-close.service';
import { LeaderboardPeriodRow } from './leaderboard-period.entity';
import { LeaderboardService } from './leaderboard.service';
import { PrizesService } from './prizes.service';
import { parseLeaderboardRules } from './leaderboard-settings';
import { parsePrizeRules } from './prize-settings';

loadEnv();

/**
 * Davr yopish va "muzlatilgan reyting" kafolati — haqiqiy bazada.
 *
 * Nega mock yetmaydi: kafolatning o'zi ikki jadval orasidagi
 * kelishuvda (`leaderboard_periods` ↔ `acorn_ledger`), uchinchi
 * tomoni esa snapshotdan o'qish. Mock har uchalasini ham
 * soxtalashtirar va "yopilgandan keyin o'rin o'zgarmaydi"
 * degan asosiy va'dani umuman tekshirmasdi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USERS = {
  top: '00000000-0000-4000-8000-00000000c101',
  mid: '00000000-0000-4000-8000-00000000c102',
};

/** O'tmishdagi bo'sh oy: global reyting butun jadvalni ko'radi. */
const DAY = '2024-03-14';
const PERIOD_KEY = '2024-03';
/** Yopish ishi shu paytda ishga tushgandek — o'tgan davr 2024-03. */
const NOW = new Date('2024-04-10T07:00:00Z');

/** `regions` sozlamasi — standart ro'yxat bilan. */
const regionsStub = {
  all: async () => REGIONS_DEFAULT,
  selectable: async () => REGIONS_DEFAULT.filter((region) => region.isActive),
  find: async (code: string | null) =>
    REGIONS_DEFAULT.find((region) => region.code === code) ?? null,
  snapshotName: (region: { name: { uz: string } }) => region.name.uz,
};

describe('Davr yopish (baza bilan)', () => {
  let dataSource: DataSource;
  let close: LeaderboardCloseService;
  let leaderboards: LeaderboardService;
  let ledger: AcornLedgerService;
  let available = true;

  const audit = { record: jest.fn() };
  const settings = {
    getLeaderboards: jest.fn(async () => parseLeaderboardRules(undefined)),
    getPrizes: jest.fn(async () => parsePrizeRules(undefined)),
  };
  /** Sinov boshlangan moment — tozalash shu paytdan keyingi qatorlarni oladi. */
  const suiteStart = new Date();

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

    let index = 0;
    for (const id of Object.values(USERS)) {
      index += 1;
      await dataSource.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
         VALUES ($1, $2, $3, 'USER', true, now(), now())
         ON CONFLICT DO NOTHING`,
        [id, `+99800000${String(200 + index)}`, `Sinov ${index}`],
      );
    }

    leaderboards = new LeaderboardService(
      dataSource.getRepository(AcornLedger),
      dataSource.getRepository(Friendship),
      settings as never,
      new PrizesService(settings as never),
      regionsStub as never,
    );
    close = new LeaderboardCloseService(
      dataSource.getRepository(LeaderboardPeriodRow),
      dataSource,
      leaderboards,
      new PrizesService(settings as never),
      settings as never,
      // Bu faylda sovrin jadvali yo'q (`parsePrizeRules(undefined)`),
      // ya'ni avtomatik e'lon yo'li umuman ishga tushmaydi.
      { announceAutomatic: jest.fn() } as never,
      audit as never,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    const ids = Object.values(USERS);
    await cleanup();
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [ids]);
    await dataSource.destroy();
  });

  async function cleanup() {
    const ids = Object.values(USERS);
    await dataSource.query('DELETE FROM acorn_ledger WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM daily_activity WHERE user_id = ANY($1)', [ids]);
    // Faqat **shu yurish** yaratgan davrlar: sinov bir necha
    // davrni bir yo'la yopadi va kalitlarini oldindan bilmaydi,
    // lekin shartsiz `DELETE` umumiy bazada haqiqiy muzlatilgan
    // natijalarni (va ular bilan birga sovrin tarixini) o'chirib
    // yuborardi.
    await dataSource.query('DELETE FROM leaderboard_periods WHERE created_at >= $1', [suiteStart]);
  }

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
    // Maxfiylik va chetlatish sinovlari qatorni o'zgartiradi —
    // keyingi test toza holatdan boshlasin.
    await dataSource.query(
      `UPDATE user_gamification
          SET acorns_total = 0, leaderboard_visibility = NULL,
              leaderboard_ban_global = false, leaderboard_banned_at = NULL
        WHERE user_id = ANY($1)`,
      [Object.values(USERS)],
    );
    ledger = new AcornLedgerService(dataSource.getRepository(AcornLedger), dataSource, {
      recomputeLevel: async () => undefined,
    } as unknown as LevelService);
  });

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  async function award(userId: string, amount: number, dayKey = DAY) {
    await dataSource.query(
      `INSERT INTO acorn_ledger
         (user_id, code, amount, idempotency_key, day_key, counts_for_leaderboard, created_at)
       VALUES ($1, 'ACTIVE_MINUTE', $2, $3, $4, true, now())`,
      [userId, amount, `CLOSETEST:${userId}:${Math.random()}`, dayKey],
    );
  }

  async function minutes(userId: string, value: number, dayKey = DAY) {
    await dataSource.query(
      `INSERT INTO daily_activity (user_id, day_key, valid_minutes, reading_seconds)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, day_key) DO UPDATE SET valid_minutes = EXCLUDED.valid_minutes`,
      [userId, dayKey, value, value * 60],
    );
  }

  /** Sinov uchun yopilgan davr qatori (snapshotsiz). */
  async function closeRange(startDay: string, endDay: string) {
    await dataSource.query(
      `INSERT INTO leaderboard_periods
         (scope, period, period_key, start_day, end_day, starts_at, ends_at, closed_at)
       VALUES ('GLOBAL', 'WEEK', $1, $2::date, $3::date, now(), now(), now())`,
      [`T-${startDay}`, startDay, endDay],
    );
  }

  async function seedPeriod() {
    await award(USERS.top, 300);
    await minutes(USERS.top, 30);
    await award(USERS.mid, 200);
    await minutes(USERS.mid, 30);
  }

  it('tugagan davrni yopadi va o‘rinlarni saqlaydi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();

    const result = await close.closeDue(NOW);

    expect(result.closed).toBeGreaterThanOrEqual(1);

    const rows = await dataSource.query(
      `SELECT s.rank, s.points, s.minutes, s.user_id
         FROM leaderboard_periods p
         JOIN leaderboard_snapshots s ON s.period_id = p.id
        WHERE p.period = 'MONTH' AND p.period_key = $1
        ORDER BY s.rank`,
      [PERIOD_KEY],
    );
    expect(rows).toEqual([
      expect.objectContaining({ rank: 1, points: 300, minutes: 30, user_id: USERS.top }),
      expect.objectContaining({ rank: 2, points: 200, minutes: 30, user_id: USERS.mid }),
    ]);
  });

  it('ikkinchi yurish davrni takrorlamaydi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();

    await close.closeDue(NOW);
    const second = await close.closeDue(NOW);

    expect(second.closed).toBe(0);
    const [{ count }] = await dataSource.query(
      `SELECT count(*)::int FROM leaderboard_periods WHERE period_key = $1`,
      [PERIOD_KEY],
    );
    expect(count).toBe(1);
  });

  it('yopilgan davrdagi kun uchun kelgan ochko ochiq oyda hisoblanadi', async () => {
    if (skipIfNoDb()) return;
    const late = shiftDayKey(toDayKey(new Date()), -10);
    await closeRange(shiftDayKey(late, -3), shiftDayKey(late, 3));

    const result = await ledger.award({
      userId: USERS.mid,
      code: AcornCode.ACTIVE_MINUTE,
      amount: 500,
      idempotencyKey: `CLOSETEST:late:${Math.random()}`,
      countsForLeaderboard: true,
      dayKey: late,
    });

    expect(result.awarded).toBe(true);
    const [row] = await dataSource.query(
      `SELECT counts_for_leaderboard FROM acorn_ledger WHERE user_id = $1 AND amount = 500`,
      [USERS.mid],
    );
    // Hafta yopilgan bo'lsa ham, **oy va yil ochiq**: bayroq
    // qatorda bitta va uchala davr uchun umumiy, ya'ni uni
    // o'chirish ochiq davrlardan ham ochkoni olib tashlardi.
    // Yopilgan davr snapshot bilan himoyalangan.
    expect(row.counts_for_leaderboard).toBe(true);
  });

  it('yopilgan davr javobi snapshotdan — keyingi o‘zgarish ta’sir qilmaydi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    await close.closeDue(NOW);

    // Anti-cheat sessiyani bekor qildi: ledgerda teskari yozuv.
    await dataSource.query(
      `INSERT INTO acorn_ledger
         (user_id, code, amount, idempotency_key, day_key, counts_for_leaderboard, created_at)
       VALUES ($1, 'SESSION_REVERSAL', -300, $2, $3, true, now())`,
      [USERS.top, `CLOSETEST:rev:${Math.random()}`, DAY],
    );

    const view = await leaderboards.view(USERS.mid, {
      scope: 'GLOBAL',
      period: 'MONTH',
      periodKey: PERIOD_KEY,
    });

    // Muzlatilgan natija: 1-o'rin hamon 300 ochko bilan.
    expect(view.items.map((item) => [item.rank, item.points])).toEqual([
      [1, 300],
      [2, 200],
    ]);
    expect(view.me).toMatchObject({ rank: 2, points: 200 });
    expect(view.items.every((item) => item.trend === 'SAME')).toBe(true);
  });

  it('davr yopilgandan keyin yashiringan odam ro‘yxatdan chiqadi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    await close.closeDue(NOW);

    // Foydalanuvchi keyin "meni ko'rsatma" dedi.
    await dataSource.query(
      `INSERT INTO user_gamification (user_id, leaderboard_visibility) VALUES ($1::uuid, 'HIDDEN')
       ON CONFLICT (user_id) DO UPDATE SET leaderboard_visibility = 'HIDDEN'`,
      [USERS.top],
    );

    const view = await leaderboards.view(USERS.mid, {
      scope: 'GLOBAL',
      period: 'MONTH',
      periodKey: PERIOD_KEY,
    });

    expect(view.items.map((item) => item.userId)).toEqual([USERS.mid]);
    // O'rinlar muzlatilgan: qolgan qator hamon 2-o'rinda.
    expect(view.items[0].rank).toBe(2);
    // Ishtirokchilar soni — tarixiy fakt, o'zgarmaydi.
    expect(view.participants).toBe(2);
  });

  it('keyin chetlatilgan odam ham ro‘yxatdan chiqadi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    await close.closeDue(NOW);

    await dataSource.query(
      `INSERT INTO user_gamification (user_id, leaderboard_ban_global, leaderboard_banned_at)
       VALUES ($1::uuid, true, now())
       ON CONFLICT (user_id)
       DO UPDATE SET leaderboard_ban_global = true, leaderboard_banned_at = now()`,
      [USERS.top],
    );

    const view = await leaderboards.view(USERS.mid, {
      scope: 'GLOBAL',
      period: 'MONTH',
      periodKey: PERIOD_KEY,
    });

    expect(view.items.map((item) => item.userId)).toEqual([USERS.mid]);
  });

  it('yashiringan foydalanuvchi o‘z tarixiy o‘rnini ko‘radi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    await close.closeDue(NOW);
    await dataSource.query(
      `INSERT INTO user_gamification (user_id, leaderboard_visibility) VALUES ($1::uuid, 'HIDDEN')
       ON CONFLICT (user_id) DO UPDATE SET leaderboard_visibility = 'HIDDEN'`,
      [USERS.top],
    );

    const view = await leaderboards.view(USERS.top, {
      scope: 'GLOBAL',
      period: 'MONTH',
      periodKey: PERIOD_KEY,
    });

    expect(view.me).toMatchObject({ rank: 1, points: 300 });
  });

  it('muzlatilgan davrda ham `limit` hurmat qilinadi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();
    await close.closeDue(NOW);

    const view = await leaderboards.view(USERS.mid, {
      scope: 'GLOBAL',
      period: 'MONTH',
      periodKey: PERIOD_KEY,
      limit: 1,
    });

    expect(view.items).toHaveLength(1);
    // Top 1 ichida emasman — oxirgi qator o'zimnikiga almashadi.
    expect(view.items[0]).toMatchObject({ isMe: true, rank: 2 });
  });

  it('juda eski davr yopilmaydi', async () => {
    if (skipIfNoDb()) return;
    await seedPeriod();

    // Bir yildan keyin ishga tushgan yurish 2024-03 ni ko'rmaydi.
    await close.closeDue(new Date('2025-04-10T07:00:00Z'));

    const [{ count }] = await dataSource.query(
      `SELECT count(*)::int FROM leaderboard_periods WHERE period_key = $1`,
      [PERIOD_KEY],
    );
    expect(count).toBe(0);
  });
});
