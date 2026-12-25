import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { Celebration } from './celebration.entity';
import { CelebrationType } from './celebration.enum';
import { CelebrationsService } from './celebrations.service';

loadEnv();

/**
 * Bayram hodisalarining **haqiqiy bazadagi** xulqi.
 *
 * Nega mock yetmaydi: takrorlanishdan himoya unikal indeksga
 * tayanadi, va `.orIgnore()` konfliktida TypeORM `generatedMaps` ga
 * bo'sh obyekt (`{}`) qo'yadi — u truthy, ya'ni "yaratildi" deb
 * o'qilsa javobga `id: undefined` li bayram tushadi. Buni faqat
 * chinakam Postgres ko'rsatadi.
 *
 * **Bu fayl `npm test` ga kirmaydi** (`jest.config.js` dagi
 * `testPathIgnorePatterns`). Ishga tushirish: `npm run test:db`.
 */
const USER = '00000000-0000-4000-8000-00000000c1a1';
const USER_PHONE = '+998000000002';

describe('CelebrationsService (baza bilan)', () => {
  let dataSource: DataSource;
  let service: CelebrationsService;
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
      console.error('Bazaga ulanib bo‘lmadi — bayram testlari o‘tkazib yuborildi:', error);
      available = false;
      return;
    }

    try {
      await dataSource.query(
        `INSERT INTO users (id, phone, role, "isActive", created_at, updated_at)
         VALUES ($1, $2, 'USER', true, now(), now())
         ON CONFLICT DO NOTHING`,
        [USER, USER_PHONE],
      );
    } catch (error) {
      await dataSource.destroy();
      available = false;
      throw error;
    }

    service = new CelebrationsService(dataSource.getRepository(Celebration));
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await dataSource.query('DELETE FROM celebrations WHERE user_id = $1', [USER]);
    await dataSource.query('DELETE FROM users WHERE id = $1', [USER]);
    await dataSource.destroy();
  });

  beforeEach(async () => {
    if (!available) return;
    await dataSource.query('DELETE FROM celebrations WHERE user_id = $1', [USER]);
  });

  const skipIfNoDb = () => {
    if (!available) {
      console.warn('ALLOW_DB_SPEC=1 berilmagan — bayram testlari o‘tkazib yuborildi.');
    }
    return !available;
  };

  const emit = (key: string, type = CelebrationType.GOAL_REACHED) =>
    service.emit(dataSource.manager, {
      userId: USER,
      type,
      idempotencyKey: key,
      payload: { acorns: 10 },
    });

  it("birinchi yozuv to'liq obyekt qaytaradi", async () => {
    if (skipIfNoDb()) return;

    const created = await emit('GOALC:test:2026-10-14');

    expect(created).not.toBeNull();
    expect(created?.id).toEqual(expect.any(String));
    expect(created?.type).toBe(CelebrationType.GOAL_REACHED);
    expect(created?.display).toBe('MODAL');
    expect(created?.payload).toEqual({ acorns: 10 });
  });

  it("takroriy kalit `null` qaytaradi — bo'sh obyekt emas", async () => {
    if (skipIfNoDb()) return;

    await emit('GOALC:test:2026-10-14');
    const second = await emit('GOALC:test:2026-10-14');

    expect(second).toBeNull();

    const rows = await dataSource.query(
      'SELECT count(*)::int AS n FROM celebrations WHERE user_id = $1',
      [USER],
    );
    expect(rows[0].n).toBe(1);
  });

  it("ko'rsatilmaganlar tartibi: MODAL'lar priority bo'yicha", async () => {
    if (skipIfNoDb()) return;

    await emit('a', CelebrationType.LEVEL_UP);
    await emit('b', CelebrationType.GOAL_REACHED);
    await emit('c', CelebrationType.FREEZE_USED);

    const pending = await service.pending(USER);

    expect(pending.map((row) => row.type)).toEqual([
      CelebrationType.FREEZE_USED,
      CelebrationType.GOAL_REACHED,
      CelebrationType.LEVEL_UP,
    ]);
    // Ichki maydonlar javobga tushmaydi.
    expect(Object.keys(pending[0]).sort()).toEqual([
      'createdAt',
      'display',
      'id',
      'payload',
      'priority',
      'type',
    ]);
  });

  it('ack ikkinchi marta hisoblanmaydi', async () => {
    if (skipIfNoDb()) return;

    const created = await emit('GOALC:test:2026-10-14');
    const first = await service.ack(USER, [created!.id]);
    const second = await service.ack(USER, [created!.id]);

    expect(first).toBe(1);
    expect(second).toBe(0);
    expect(await service.pending(USER)).toHaveLength(0);
  });

  it('boshqa foydalanuvchining hodisasi ack qilinmaydi', async () => {
    if (skipIfNoDb()) return;

    const created = await emit('GOALC:test:2026-10-14');
    const affected = await service.ack('00000000-0000-4000-8000-0000000000ff', [created!.id]);

    expect(affected).toBe(0);
    expect(await service.pending(USER)).toHaveLength(1);
  });
});
