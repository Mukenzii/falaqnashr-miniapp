import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { AcornCode } from './acorn-code.enum';
import { AcornLedger } from './acorn-ledger.entity';
import { AcornLedgerService } from './acorn-ledger.service';
import { Celebration } from './celebration.entity';
import { CelebrationsService } from './celebrations.service';
import { DailyActivity } from './daily-activity.entity';
import { ActivityHistoryService } from './activity-history.service';
import { DailyActivityService } from './daily-activity.service';
import { DEFAULT_ANTI_CHEAT } from './anti-cheat';
import { DEFAULT_EARN_RULES } from './earn-rules';
import { DEFAULT_GENERAL_RULES } from './general-settings';
import { DEFAULT_GOAL_RULES } from './goal-settings';
import { DEFAULT_STREAK_RULES } from './streak-settings';
import { GamificationSettingsService } from './gamification-settings.service';
import { GamificationStateService } from './gamification-state.service';
import { LevelService } from './level.service';
import { RulesEngineService } from './rules-engine.service';
import { shiftDayKey, toDayKey } from './day-key';

loadEnv();

/**
 * Kechikkan oflayn kunning **haqiqiy bazadagi** ta'siri (§4.6).
 *
 * Nega mock yetmaydi: qayta hisoblash `daily_activity` dan
 * o'qiladi, muzlatgich belgisi o'sha jadvalda yangilanadi va
 * `FREEZE_USED` bayrami `celebrations` dagi unikal kalit bo'yicha
 * o'chiriladi — uchala tomon ham chinakam Postgres'siz
 * tekshirilmaydi. Mock'da bu faqat chaqiruvlar sanog'i bo'lardi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USER = '00000000-0000-4000-8000-00000000c1a9';
const USER_PHONE = '+998000000009';
const GOAL = 20;

describe('Kechikkan kun va seriya (baza bilan)', () => {
  let dataSource: DataSource;
  let engine: RulesEngineService;
  let available = true;

  const today = toDayKey(new Date());
  const day = (back: number) => shiftDayKey(today, -back);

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

    await dataSource.query(
      `INSERT INTO users (id, phone, role, "isActive", created_at, updated_at)
       VALUES ($1, $2, 'USER', true, now() - interval '400 days', now())
       ON CONFLICT DO NOTHING`,
      [USER, USER_PHONE],
    );

    // Yong'oq qoidalari o'chirilgan: bu test seriyani tekshiradi,
    // ledger va darajalar o'z fayllarida sinalgan. Yagona
    // istisno — `STREAK_7`: kechikkan ma'lumot seriyani bir
    // qadamda 7 dan oshirib yuborganda bosqich mukofoti
    // yo'qolmasligi shu yerda tekshiriladi.
    const inactive = Object.fromEntries(
      Object.entries(DEFAULT_EARN_RULES).map(([code, rule]) => [
        code,
        { ...rule, isActive: rule.code === AcornCode.STREAK_7 },
      ]),
    );
    const settings = {
      getAll: async () => ({
        antiCheat: DEFAULT_ANTI_CHEAT,
        earnRules: inactive,
        goal: { ...DEFAULT_GOAL_RULES, defaultMinutes: GOAL },
        streak: DEFAULT_STREAK_RULES,
      }),
      getEarnRules: async () => inactive,
      getStreak: async () => DEFAULT_STREAK_RULES,
      getGeneral: async () => DEFAULT_GENERAL_RULES,
      getAntiCheat: async () => DEFAULT_ANTI_CHEAT,
      getGoal: async () => ({ ...DEFAULT_GOAL_RULES, defaultMinutes: GOAL }),
    } as unknown as GamificationSettingsService;

    engine = new RulesEngineService(
      settings,
      new GamificationStateService(settings, dataSource),
      new ActivityHistoryService(dataSource.getRepository(DailyActivity)),
      new DailyActivityService(),
      new AcornLedgerService(
        dataSource.getRepository(AcornLedger),
        dataSource,
        {} as unknown as LevelService,
      ),
      new CelebrationsService(dataSource.getRepository(Celebration)),
      // Bob va kitob qoidalari `applyActivity` da chaqirilmaydi.
      {} as never,
      {} as never,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM users WHERE id = $1', [USER]);
    await dataSource.destroy();
  });

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
  });

  const cleanup = async () => {
    for (const table of ['celebrations', 'acorn_ledger', 'daily_activity', 'user_gamification']) {
      await dataSource.query(`DELETE FROM ${table} WHERE user_id = $1`, [USER]);
    }
  };

  const skipIfNoDb = () => {
    if (!available) {
      console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    }
    return !available;
  };

  const seedDay = (dayKey: string, minutes: number, frozen = false) =>
    dataSource.query(
      `INSERT INTO daily_activity
         (user_id, day_key, reading_seconds, listening_seconds, valid_minutes, pages,
          goal_minutes_snapshot, goal_met, frozen, acorns, updated_at)
       VALUES ($1, $2, $3, 0, $4, 0, $5, $6, $7, 0, now())`,
      [USER, dayKey, minutes * 60, minutes, minutes >= GOAL ? GOAL : null, minutes >= GOAL, frozen],
    );

  const seedState = (current: number, lastDayKey: string, freezes = 0) =>
    dataSource.query(
      `INSERT INTO user_gamification
         (user_id, streak_current, streak_best, streak_last_day_key, streak_closed_through,
          freezes_available, updated_at)
       VALUES ($1, $2, $2, $3, $3, $4, now())`,
      [USER, current, lastDayKey, freezes],
    );

  const readState = async () => {
    const [row] = await dataSource.query(
      `SELECT streak_current, streak_best, freezes_available FROM user_gamification
        WHERE user_id = $1`,
      [USER],
    );
    return row;
  };

  const applyLate = (dayKey: string) =>
    dataSource.transaction((em) =>
      engine.applyActivity(em, {
        userId: USER,
        dayKey,
        format: BookFormat.EBOOK,
        acceptedSeconds: GOAL * 60,
        countedPages: 0,
        sessionId: '00000000-0000-4000-8000-0000000000ff',
      }),
    );

  it('oynadagi kechikkan kun uzilgan seriyani tiklaydi', async () => {
    if (skipIfNoDb()) return;
    // 4 va 3 kun oldin bajarilgan, 2 kun oldingisi bo'sh qolgan,
    // kecha bajarilgan → seriya 1 ga tushgan.
    await seedDay(day(4), 25);
    await seedDay(day(3), 25);
    await seedDay(day(1), 25);
    await seedState(1, day(1));

    const result = await applyLate(day(2));

    expect(result.goalReached).toBe(true);
    expect(result.streakCurrent).toBe(4);
    expect((await readState()).streak_current).toBe(4);
  });

  it('kun o‘z kuchi bilan bajarilsa muzlatgich qaytariladi', async () => {
    if (skipIfNoDb()) return;
    await seedDay(day(4), 25);
    await seedDay(day(3), 25);
    // 2 kun oldingisi muzlatgich bilan qoplangan, zaxira sarflangan.
    await seedDay(day(2), 0, true);
    await seedDay(day(1), 25);
    await seedState(3, day(1), 0);
    await dataSource.query(
      `INSERT INTO celebrations (user_id, type, display, payload, priority, idempotency_key,
                                 created_at)
       VALUES ($1, 'FREEZE_USED', 'TOAST', '{}'::jsonb, 0, $2, now())`,
      [USER, `FREEZE:${USER}:${day(2)}`],
    );

    await applyLate(day(2));

    const state = await readState();
    // Muzlatgich qaytdi, kun endi o'z kuchi bilan bajarilgan:
    // 4 · 3 · 2 · 1 kun oldin — zanjir to'rt kun.
    expect(state.freezes_available).toBe(1);
    expect(state.streak_current).toBe(4);

    const [row] = await dataSource.query(
      'SELECT frozen FROM daily_activity WHERE user_id = $1 AND day_key = $2',
      [USER, day(2)],
    );
    expect(row.frozen).toBe(false);

    const [{ count }] = await dataSource.query(
      'SELECT count(*)::int FROM celebrations WHERE user_id = $1 AND idempotency_key = $2',
      [USER, `FREEZE:${USER}:${day(2)}`],
    );
    expect(count).toBe(0);
  });

  it('kesib o‘tilgan 7-kun bosqichi yo‘qolmaydi', async () => {
    if (skipIfNoDb()) return;
    // 8…3 kun oldin bajarilgan (6 kun), 2 kun oldingisi bo'sh →
    // seriya uzilgan, kecha bajarilgan → joriy 1. Kechikkan
    // ma'lumot 2-kunni to'ldirsa zanjir 8 bo'ladi, ya'ni 7-kun
    // bosqichi **kesib o'tiladi** — mukofot baribir berilishi kerak.
    for (const back of [8, 7, 6, 5, 4, 3]) {
      await seedDay(day(back), 25);
    }
    await seedDay(day(1), 25);
    await seedState(1, day(1));

    const result = await applyLate(day(2));

    expect(result.streakCurrent).toBe(8);
    const [row] = await dataSource.query(
      `SELECT amount FROM acorn_ledger WHERE user_id = $1 AND idempotency_key = $2`,
      [USER, `STREAK7:${USER}:7`],
    );
    expect(row?.amount).toBeGreaterThan(0);
    expect(result.celebrations.map((c) => c.type)).toContain('STREAK_MILESTONE');
  });

  it('oynadan tashqaridagi kun seriyaga tegmaydi', async () => {
    if (skipIfNoDb()) return;
    // Standart oyna 72 soat = 3 kun; 10 kun oldingisi undan eski.
    await seedDay(day(1), 25);
    await seedState(1, day(1));

    const result = await applyLate(day(10));

    expect(result.streakCurrent).toBe(1);
    expect((await readState()).streak_current).toBe(1);
    // Vaqt baribir yozilgan.
    const [row] = await dataSource.query(
      'SELECT valid_minutes FROM daily_activity WHERE user_id = $1 AND day_key = $2',
      [USER, day(10)],
    );
    expect(row.valid_minutes).toBe(GOAL);
  });
});
