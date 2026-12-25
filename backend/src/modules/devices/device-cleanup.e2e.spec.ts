import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { CleanupDuplicateDevices1795300000000 } from '@database/migrations/1795300000000-CleanupDuplicateDevices';

loadEnv();

/**
 * Dublikat qurilmalarni tozalash migratsiyasi — haqiqiy bazada.
 *
 * Nega test kerak: bu bir martalik skript, lekin uning SQL'i
 * **litsenziya kalitiga** tegadi. Noto'g'ri qator o'chirilsa,
 * foydalanuvchi yuklab olingan kitobini ocholmay qoladi
 * (`license.device_not_found`) va buni orqaga qaytarib
 * bo'lmaydi. Migratsiya klassi aynan o'zi chaqiriladi —
 * SQL'ning nusxasi emas.
 *
 * Har test o'z tranzaksiyasida bajariladi va **qaytariladi**:
 * bazadagi haqiqiy qurilmalarga tegilmaydi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USERS = {
  a: '00000000-0000-4000-8000-0000000ee001',
  b: '00000000-0000-4000-8000-0000000ee002',
};

interface Row {
  deviceId: string;
  fcmToken: string | null;
  publicKey: string | null;
}

describe('Dublikat qurilmalarni tozalash (baza bilan)', () => {
  let dataSource: DataSource;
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
    }
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  /**
   * Berilgan qurilmalarni yaratib, migratsiyani ishga tushiradi
   * va natijani qaytaradi. Hammasi `ROLLBACK` bilan tugaydi.
   */
  async function run(
    devices: {
      userId: string;
      deviceId: string;
      token?: string;
      key?: string;
      seenDaysAgo?: number;
      updatedDaysAgo?: number;
    }[],
  ): Promise<Row[]> {
    const runner = dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await runner.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
         VALUES ($1, '+998000008001', 'A', 'USER', true, now(), now()),
                ($2, '+998000008002', 'B', 'USER', true, now(), now())
         ON CONFLICT (id) DO NOTHING`,
        [USERS.a, USERS.b],
      );

      for (const device of devices) {
        await runner.query(
          `INSERT INTO devices ("userId", "deviceId", "fcmToken", "publicKey", "lastSeenAt",
                                created_at, updated_at)
           VALUES ($1, $2, $3, $4, now() - ($5 || ' days')::interval, now(),
                   now() - ($6 || ' days')::interval)`,
          [
            device.userId,
            device.deviceId,
            device.token ?? null,
            device.key ?? null,
            String(device.seenDaysAgo ?? 0),
            String(device.updatedDaysAgo ?? 0),
          ],
        );
      }

      await new CleanupDuplicateDevices1795300000000().up(runner);

      return runner.query(
        `SELECT "deviceId", "fcmToken", "publicKey"
           FROM devices WHERE "userId" = ANY($1)
          -- deviceId ikki foydalanuvchida bir xil bo'lishi
          -- mumkin (bitta telefon), shuning uchun tartib
          -- kalit bilan ham aniqlanadi.
          ORDER BY "deviceId", "publicKey"`,
        [[USERS.a, USERS.b]],
      );
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  }

  it('bir xil tokenli dublikatdan eng yangisi qoladi', async () => {
    if (skipIfNoDb()) return;
    const rows = await run([
      { userId: USERS.a, deviceId: 'eski', token: 'TOKEN-X', updatedDaysAgo: 3 },
      { userId: USERS.a, deviceId: 'yangi', token: 'TOKEN-X', updatedDaysAgo: 0 },
    ]);

    expect(rows).toEqual([{ deviceId: 'yangi', fcmToken: 'TOKEN-X', publicKey: null }]);
  });

  it('litsenziya kaliti bor qator o‘chirilmaydi, faqat tokeni bo‘shaydi', async () => {
    if (skipIfNoDb()) return;
    // Eng xavfli ssenariy: eskisida kalit bor, yangisida yo'q.
    // Qatorni o'chirsak, foydalanuvchi kitobini ocholmay qolardi.
    const rows = await run([
      { userId: USERS.a, deviceId: 'eski', token: 'TOKEN-X', key: 'KEY-A', updatedDaysAgo: 3 },
      { userId: USERS.a, deviceId: 'yangi', token: 'TOKEN-X', updatedDaysAgo: 0 },
    ]);

    expect(rows).toEqual([
      { deviceId: 'eski', fcmToken: null, publicKey: 'KEY-A' },
      { deviceId: 'yangi', fcmToken: 'TOKEN-X', publicKey: null },
    ]);
  });

  it('telefonda akkaunt almashtirilgan bo‘lsa token hozirgi egasida qoladi', async () => {
    if (skipIfNoDb()) return;
    const rows = await run([
      { userId: USERS.a, deviceId: 'tel', token: 'TOKEN-X', key: 'KEY-A', updatedDaysAgo: 5 },
      { userId: USERS.b, deviceId: 'tel', token: 'TOKEN-X', key: 'KEY-B', updatedDaysAgo: 0 },
    ]);

    // A ning qatori saqlanadi (kaliti bor), lekin tokensiz:
    // aks holda A ning bildirishnomasi B ning telefoniga tushardi.
    expect(rows).toEqual([
      { deviceId: 'tel', fcmToken: null, publicKey: 'KEY-A' },
      { deviceId: 'tel', fcmToken: 'TOKEN-X', publicKey: 'KEY-B' },
    ]);
  });

  it('eski va kalitsiz yozuv o‘chadi, kalitlisi qoladi', async () => {
    if (skipIfNoDb()) return;
    const rows = await run([
      { userId: USERS.a, deviceId: 'olik', seenDaysAgo: 200 },
      { userId: USERS.a, deviceId: 'kalitli', key: 'KEY-A', seenDaysAgo: 200 },
      { userId: USERS.a, deviceId: 'yangi', seenDaysAgo: 5 },
    ]);

    expect(rows.map((row) => row.deviceId)).toEqual(['kalitli', 'yangi']);
  });

  it('tegishli bo‘lmagan qatorlarga tegmaydi', async () => {
    if (skipIfNoDb()) return;
    const rows = await run([
      { userId: USERS.a, deviceId: 'a-tel', token: 'TOKEN-A', key: 'KEY-A' },
      { userId: USERS.b, deviceId: 'b-tel', token: 'TOKEN-B', key: 'KEY-B' },
    ]);

    expect(rows).toEqual([
      { deviceId: 'a-tel', fcmToken: 'TOKEN-A', publicKey: 'KEY-A' },
      { deviceId: 'b-tel', fcmToken: 'TOKEN-B', publicKey: 'KEY-B' },
    ]);
  });
});
