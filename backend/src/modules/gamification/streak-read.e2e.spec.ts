import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { ActivityHistoryService } from './activity-history.service';
import { DailyActivity } from './daily-activity.entity';
import { DailyActivityService } from './daily-activity.service';
import { finishedStreaks, lastSevenDays, calendarStatus } from './streak-view';

loadEnv();

/**
 * Muzlatilgan kunning **haqiqiy bazadagi** yo'li.
 *
 * Nega mock yetmaydi: xato aynan yozuv va o'qish tomonining
 * kelishmasligida edi — dvigatel `DayOutcome.FROZEN` hodisasini
 * chiqarardi, lekin `daily_activity.frozen` hech qachon `true`
 * bo'lmasdi, ya'ni kalendarda `FREEZE` holati hech qachon
 * chiqmasdi va seriya zanjiri muzlatilgan kunda ikkiga bo'linib
 * ketardi. Mock'li test ikkala tomonni ham o'zi soxtalashtirgani
 * uchun buni ko'rsata olmaydi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USER = '00000000-0000-4000-8000-00000000c1a2';
const USER_PHONE = '+998000000003';

describe('Muzlatilgan kun (baza bilan)', () => {
  let dataSource: DataSource;
  let daily: DailyActivityService;
  let history: ActivityHistoryService;
  let available = true;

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
       VALUES ($1, $2, 'USER', true, now(), now())
       ON CONFLICT DO NOTHING`,
      [USER, USER_PHONE],
    );

    daily = new DailyActivityService();
    history = new ActivityHistoryService(dataSource.getRepository(DailyActivity));
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await dataSource.query('DELETE FROM daily_activity WHERE user_id = $1', [USER]);
    await dataSource.query('DELETE FROM users WHERE id = $1', [USER]);
    await dataSource.destroy();
  });

  beforeEach(async () => {
    if (!available) return;
    await dataSource.query('DELETE FROM daily_activity WHERE user_id = $1', [USER]);
  });

  const skipIfNoDb = () => {
    if (!available) {
      console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    }
    return !available;
  };

  const seedGoalMet = (dayKey: string) =>
    dataSource.query(
      `INSERT INTO daily_activity
         (user_id, day_key, reading_seconds, listening_seconds, valid_minutes, pages,
          goal_minutes_snapshot, goal_met, frozen, acorns)
       VALUES ($1, $2, 1320, 0, 22, 30, 20, true, false, 32)`,
      [USER, dayKey],
    );

  it('faollik bo‘lmagan kunga qator yaratadi va `frozen` qo‘yadi', async () => {
    if (skipIfNoDb()) return;

    await daily.markFrozen(dataSource.manager, USER, ['2026-10-13']);

    const facts = await history.factsByDay(USER, ['2026-10-13']);
    expect(facts.get('2026-10-13')).toMatchObject({
      frozen: true,
      goalMet: false,
      minutes: 0,
      activeSeconds: 0,
    });
    expect(calendarStatus(facts.get('2026-10-13')!)).toBe('FREEZE');
  });

  it('mavjud qatorni yo‘qotmaydi — faqat `frozen` ni yangilaydi', async () => {
    if (skipIfNoDb()) return;

    await seedGoalMet('2026-10-13');
    await daily.markFrozen(dataSource.manager, USER, ['2026-10-13']);

    const facts = await history.factsByDay(USER, ['2026-10-13']);
    expect(facts.get('2026-10-13')).toMatchObject({ frozen: true, goalMet: true, minutes: 22 });
    // Maqsad bajarilgan kun baribir `GOAL_MET` ko'rinadi.
    expect(calendarStatus(facts.get('2026-10-13')!)).toBe('GOAL_MET');
  });

  it('takroriy chaqiruv xato bermaydi', async () => {
    if (skipIfNoDb()) return;

    await daily.markFrozen(dataSource.manager, USER, ['2026-10-13']);
    await expect(
      daily.markFrozen(dataSource.manager, USER, ['2026-10-13', '2026-10-14']),
    ).resolves.toBeUndefined();

    const facts = await history.factsByDay(USER, ['2026-10-13', '2026-10-14']);
    expect([...facts.values()].every((day) => day.frozen)).toBe(true);
  });

  it('muzlatilgan kun zanjirni ikkiga bo‘lmaydi', async () => {
    if (skipIfNoDb()) return;

    // Du–Ya, chorshanba muzlatgich bilan qoplangan.
    for (const day of ['2026-10-12', '2026-10-13', '2026-10-15', '2026-10-16', '2026-10-17']) {
      await seedGoalMet(day);
    }
    await daily.markFrozen(dataSource.manager, USER, ['2026-10-14']);

    const days = await history.streakDays(USER);
    expect(days).toHaveLength(6);

    const spans = finishedStreaks(days, { lastDayKey: null, streak: 0 }, 5, 5, {
      frozenDayExtendsStreak: false,
    });
    // Bitta zanjir: 12–17, muzlatilgan kun sanalmaydi (5 kun).
    expect(spans).toEqual([
      { startDate: '2026-10-12', endDate: '2026-10-17', days: 5, isLongest: true },
    ]);
  });

  it('hafta nuqtalarida FROZEN holati chiqadi', async () => {
    if (skipIfNoDb()) return;

    await daily.markFrozen(dataSource.manager, USER, ['2026-10-13']);

    const facts = await history.factsByDay(
      USER,
      lastSevenDays('2026-10-14', new Map()).map((day) => day.dayKey),
    );
    expect(lastSevenDays('2026-10-14', facts)[5].state).toBe('FROZEN');
  });
});
