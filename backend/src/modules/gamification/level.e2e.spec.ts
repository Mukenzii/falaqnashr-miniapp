import { DataSource, EntityManager } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { Celebration } from './celebration.entity';
import { CelebrationsService } from './celebrations.service';
import { DEFAULT_LEVELS } from './level-rules';
import { LevelService } from './level.service';
import { GamificationSettingsService } from './gamification-settings.service';
import { GamificationStateService } from './gamification-state.service';
import { UserGamification } from './user-gamification.entity';

loadEnv();

/**
 * Daraja berish va qaytarishning **haqiqiy bazadagi** xulqi.
 *
 * Nega mock yetmaydi: takroriy bayramdan himoya `celebrations`
 * dagi unikal indeksga tayanadi, daraja qaytarilganda esa o'sha
 * yozuvlar `idempotency_key` bo'yicha **o'chiriladi** — ikkala
 * tomonni ham faqat chinakam Postgres ko'rsatadi. Mock'da bu
 * shunchaki chaqiruvlar sanog'i bo'lib qolardi.
 *
 * Sozlamalar tahlili alohida (`level-rules.spec.ts`) sinaladi,
 * shuning uchun bu yerda narvon qat'iy.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USER = '00000000-0000-4000-8000-00000000c1a3';

const USER_PHONE = '+998000000004';

describe('LevelService (baza bilan)', () => {
  let dataSource: DataSource;
  let service: LevelService;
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
      console.error('Bazaga ulanib bo‘lmadi — daraja testlari o‘tkazib yuborildi:', error);
      available = false;
      return;
    }

    await dataSource.query(
      `INSERT INTO users (id, phone, role, "isActive", created_at, updated_at)
       VALUES ($1, $2, 'USER', true, now(), now())
       ON CONFLICT DO NOTHING`,
      [USER, USER_PHONE],
    );

    const settings = {
      getAll: async () => ({ levels: DEFAULT_LEVELS, levelsBroken: false }),
      getGoal: async () => ({ reminderDefaultEnabled: true, reminderDefaultTime: '21:00' }),
    } as unknown as GamificationSettingsService;

    service = new LevelService(
      settings,
      new GamificationStateService(settings, dataSource),
      new CelebrationsService(dataSource.getRepository(Celebration)),
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await dataSource.query('DELETE FROM celebrations WHERE user_id = $1', [USER]);
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = $1', [USER]);
    await dataSource.query('DELETE FROM users WHERE id = $1', [USER]);
    await dataSource.destroy();
  });

  beforeEach(async () => {
    if (!available) return;
    await dataSource.query('DELETE FROM celebrations WHERE user_id = $1', [USER]);
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = $1', [USER]);
  });

  const skipIfNoDb = () => {
    if (!available) {
      console.warn('ALLOW_DB_SPEC=1 berilmagan — daraja testlari o‘tkazib yuborildi.');
    }
    return !available;
  };

  /**
   * Ikkala metod ham qator qulfini oladi, ya'ni tranzaksiya
   * **majburiy** — ish vaqtida ularni heartbeat tranzaksiyasi
   * o'rab turadi.
   */
  const inTx = <T>(
    run: (service: LevelService, em: EntityManager) => Promise<T>,
    target = service,
  ): Promise<T> => dataSource.transaction((em) => run(target, em));

  const seed = (acorns: number, code: string | null) =>
    dataSource.query(
      `INSERT INTO user_gamification (user_id, acorns_total, level_code)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id) DO UPDATE SET acorns_total = $2, level_code = $3`,
      [USER, acorns, code],
    );

  const stored = async (): Promise<string | null> => {
    const row = await dataSource.getRepository(UserGamification).findOneByOrFail({ userId: USER });
    return row.levelCode;
  };

  const keys = async (): Promise<string[]> => {
    const rows = await dataSource.query(
      `SELECT idempotency_key FROM celebrations WHERE user_id = $1 ORDER BY idempotency_key`,
      [USER],
    );
    return rows.map((row: any) => row.idempotency_key);
  };

  it('chegarani kesib o‘tganda daraja beradi va bayram yozadi', async () => {
    if (skipIfNoDb()) return;

    await seed(300, 'HAVASKOR');
    const emitted = await inTx((s, em) => s.checkLevelUp(em, USER));

    expect(emitted).toHaveLength(1);
    expect(emitted[0].payload).toMatchObject({ level: { number: 2 } });
    expect(await stored()).toBe('KITOBXON');
    expect(await keys()).toEqual([`LEVEL:${USER}:KITOBXON`]);
  });

  it('takroriy chaqiruv ikkinchi bayram yasamaydi', async () => {
    if (skipIfNoDb()) return;

    await seed(300, 'HAVASKOR');
    await inTx((s, em) => s.checkLevelUp(em, USER));
    const again = await inTx((s, em) => s.checkLevelUp(em, USER));

    expect(again).toEqual([]);
    expect(await keys()).toHaveLength(1);
  });

  it('bir hodisada bir nechta daraja — har biriga bitta bayram', async () => {
    if (skipIfNoDb()) return;

    await seed(3000, 'HAVASKOR');
    const emitted = await inTx((s, em) => s.checkLevelUp(em, USER));

    expect(emitted.map((c) => (c.payload as any).level.number)).toEqual([2, 3, 4]);
    expect(await stored()).toBe('DONISHMAND');
  });

  it('bekor qilingan yong‘oqdan keyin daraja pasayadi', async () => {
    if (skipIfNoDb()) return;

    await seed(3000, 'HAVASKOR');
    await inTx((s, em) => s.checkLevelUp(em, USER));

    // Anti-cheat sessiyani bekor qildi: yong'oq yechildi.
    await seed(300, 'DONISHMAND');
    await inTx((s, em) => s.recomputeLevel(em, USER));

    expect(await stored()).toBe('KITOBXON');
  });

  it('pasayganda ololmagan darajalarning bayrami o‘chadi', async () => {
    if (skipIfNoDb()) return;

    await seed(3000, 'HAVASKOR');
    await inTx((s, em) => s.checkLevelUp(em, USER));
    await seed(300, 'DONISHMAND');
    await inTx((s, em) => s.recomputeLevel(em, USER));

    // Kalit qolsa, foydalanuvchi o'sha darajaga **halol** yetib
    // kelganda bayram ko'rsatilmasdi.
    expect(await keys()).toEqual([`LEVEL:${USER}:KITOBXON`]);
  });

  it('halol qayta ko‘tarilganda bayram yana ko‘rsatiladi', async () => {
    if (skipIfNoDb()) return;

    await seed(3000, 'HAVASKOR');
    await inTx((s, em) => s.checkLevelUp(em, USER));
    await seed(300, 'DONISHMAND');
    await inTx((s, em) => s.recomputeLevel(em, USER));

    await seed(1500, 'KITOBXON');
    const emitted = await inTx((s, em) => s.checkLevelUp(em, USER));

    expect(emitted.map((c) => (c.payload as any).level.number)).toEqual([3]);
    expect(await stored()).toBe('BILIMDON');
  });

  it('yong‘oq o‘smagan bo‘lsa pasaytirmaydi', async () => {
    if (skipIfNoDb()) return;

    await seed(3000, 'DONISHMAND');
    await inTx((s, em) => s.recomputeLevel(em, USER));

    expect(await stored()).toBe('DONISHMAND');
  });

  it('buzuq narvonda daraja berilmaydi', async () => {
    if (skipIfNoDb()) return;

    const broken = {
      getAll: async () => ({ levels: DEFAULT_LEVELS, levelsBroken: true }),
      getGoal: async () => ({ reminderDefaultEnabled: true, reminderDefaultTime: '21:00' }),
    } as unknown as GamificationSettingsService;
    const guarded = new LevelService(
      broken,
      new GamificationStateService(broken, dataSource),
      new CelebrationsService(dataSource.getRepository(Celebration)),
    );

    await seed(15000, 'HAVASKOR');
    expect(await inTx((s, em) => s.checkLevelUp(em, USER), guarded)).toEqual([]);
    expect(await stored()).toBe('HAVASKOR');
  });
});
