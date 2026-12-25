import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { AcornCode } from './acorn-code.enum';
import { AcornLedger } from './acorn-ledger.entity';
import { AcornLedgerService } from './acorn-ledger.service';
import { LevelService } from './level.service';
import { UserGamification } from './user-gamification.entity';
import { DEFAULT_EARN_RULES } from './earn-rules';

loadEnv();

/**
 * Ledgerning **haqiqiy bazadagi** xulqi.
 *
 * Idempotentlik unikal indeksga, kunlik chegara esa `SUM`/`COUNT`
 * so'roviga tayanadi — mock'li test ikkalasini ham tekshira olmaydi
 * (shunchaki chaqiruvlarni sanaydi). Shuning uchun bu yerda chinakam
 * Postgres ishlatiladi.
 *
 * **Bu fayl `npm test` ga kirmaydi** (`jest.config.js` dagi
 * `testPathIgnorePatterns`): u `users`, `acorn_ledger` va
 * `user_gamification` jadvallariga yozadi, `.env` esa ishlab
 * chiquvchining (yoki undan ham yomoni — prod) bazasiga ishora
 * qilishi mumkin. Ishga tushirish: `npm run test:db`.
 */
const USER = '00000000-0000-4000-8000-00000000f1a1';

/** Shu telefon faqat shu testniki — mavjud foydalanuvchi bilan to'qnashmasin. */
const USER_PHONE = '+998000000001';

describe('AcornLedgerService (baza bilan)', () => {
  let dataSource: DataSource;
  let service: AcornLedgerService;
  let available = true;

  beforeAll(async () => {
    // Qo'riqchi: ochiq ruxsatsiz hech qanday bazaga yozilmaydi.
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
      // Glob, sanab chiqish emas: `AcornLedger.user` va
      // `UserGamification.user` `User` ga bog'lanadi, u ro'yxatda
      // bo'lmasa TypeORM metadata xatosi beradi va test fayli
      // jimgina "o'tkazib yuborildi" holatiga o'tib, **yashil**
      // bo'lib ko'rinardi.
      entities: ['src/**/*.entity.ts'],
      synchronize: false,
    });

    try {
      await dataSource.initialize();
    } catch (error) {
      // Sabab jimgina yutilmaydi: aks holda migratsiyasiz muhitda
      // testlar "yashil" bo'lib ko'rinardi.
      console.error('Bazaga ulanib bo‘lmadi — ledger testlari o‘tkazib yuborildi:', error);
      available = false;
      return;
    }

    // Ulanish ochilgandan keyingi xato boshqa masala: uni yutib
    // yubormaymiz, lekin ulanishni albatta yopamiz.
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

    // Daraja qayta hisoblash alohida sinaladi; bu yerda sinov
    // mavzusi ledgerning o'zi.
    const levels = { recomputeLevel: async () => undefined } as unknown as LevelService;
    service = new AcornLedgerService(dataSource.getRepository(AcornLedger), dataSource, levels);
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await dataSource.query('DELETE FROM acorn_ledger WHERE user_id = $1', [USER]);
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = $1', [USER]);
    await dataSource.query('DELETE FROM users WHERE id = $1', [USER]);
    await dataSource.destroy();
  });

  beforeEach(async () => {
    if (!available) return;
    await dataSource.query('DELETE FROM acorn_ledger WHERE user_id = $1', [USER]);
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = $1', [USER]);
  });

  const skipIfNoDb = () => {
    if (!available) {
      console.warn('ALLOW_DB_SPEC=1 berilmagan — ledger testlari o‘tkazib yuborildi.');
    }
    return !available;
  };

  const award = (key: string, amount = 10, code = AcornCode.DAILY_GOAL) =>
    service.award({
      userId: USER,
      code,
      amount,
      idempotencyKey: key,
      countsForLeaderboard: true,
      dayKey: '2026-10-14',
    });

  it('yong‘oq beradi va balansni yangilaydi', async () => {
    if (skipIfNoDb()) return;

    const result = await award('A:1');

    expect(result).toEqual({ awarded: true, amount: 10 });
    await expect(service.balance(USER)).resolves.toBe(10);
  });

  // Qayta yuborilgan heartbeat yoki oflayn batch qo'shimcha yong'oq
  // bermasligi kerak (§4.5).
  it('takroriy kalit ikkinchi marta hisoblanmaydi', async () => {
    if (skipIfNoDb()) return;

    await award('A:1');
    const second = await award('A:1');

    expect(second).toEqual({ awarded: false, amount: 0 });
    await expect(service.balance(USER)).resolves.toBe(10);
  });

  // Ikki heartbeat bir vaqtda kelishi odatiy hol.
  it('parallel bir xil kalitda ham bitta yozuv qoladi', async () => {
    if (skipIfNoDb()) return;

    const results = await Promise.all([award('A:par'), award('A:par'), award('A:par')]);

    expect(results.filter((r) => r.awarded)).toHaveLength(1);
    await expect(service.balance(USER)).resolves.toBe(10);
  });

  it('balans ledger yig‘indisiga teng', async () => {
    if (skipIfNoDb()) return;

    await award('A:1', 10);
    await award('A:2', 5);
    await award('A:3', -3);

    const [row] = await dataSource.query(
      'SELECT COALESCE(SUM(amount), 0)::int AS total FROM acorn_ledger WHERE user_id = $1',
      [USER],
    );
    await expect(service.balance(USER)).resolves.toBe(row.total);
    expect(row.total).toBe(12);
  });

  describe('kunlik chegara', () => {
    it('AMOUNT chegarasi yig‘indini cheklaydi', async () => {
      if (skipIfNoDb()) return;
      const rule = { ...DEFAULT_EARN_RULES[AcornCode.ACTIVE_MINUTE], amount: 1, dailyCap: 3 };

      for (let i = 0; i < 5; i += 1) {
        await service.awardByRule(rule, {
          userId: USER,
          idempotencyKey: `M:${i}`,
          dayKey: '2026-10-14',
        });
      }

      await expect(service.balance(USER)).resolves.toBe(3);
    });

    // Iqtibos: kuniga 10 ta, har biri +2 — chegara hodisalar sonida.
    it('COUNT chegarasi hodisalar sonini cheklaydi', async () => {
      if (skipIfNoDb()) return;
      const rule = { ...DEFAULT_EARN_RULES[AcornCode.HIGHLIGHT], amount: 2, dailyCap: 3 };

      for (let i = 0; i < 5; i += 1) {
        await service.awardByRule(rule, {
          userId: USER,
          idempotencyKey: `H:${i}`,
          dayKey: '2026-10-14',
        });
      }

      // 3 ta hodisa × 2 yong'oq.
      await expect(service.balance(USER)).resolves.toBe(6);
    });

    it('chegara kun bo‘yicha alohida', async () => {
      if (skipIfNoDb()) return;
      const rule = { ...DEFAULT_EARN_RULES[AcornCode.ACTIVE_MINUTE], amount: 1, dailyCap: 2 };

      for (const day of ['2026-10-14', '2026-10-15']) {
        for (let i = 0; i < 3; i += 1) {
          await service.awardByRule(rule, {
            userId: USER,
            idempotencyKey: `D:${day}:${i}`,
            dayKey: day,
          });
        }
      }

      await expect(service.balance(USER)).resolves.toBe(4);
    });

    it('nofaol qoida yong‘oq bermaydi', async () => {
      if (skipIfNoDb()) return;
      const rule = { ...DEFAULT_EARN_RULES[AcornCode.REVIEW], isActive: false };

      const result = await service.awardByRule(rule, { userId: USER, idempotencyKey: 'R:1' });

      expect(result.awarded).toBe(false);
      await expect(service.balance(USER)).resolves.toBe(0);
    });
  });

  describe('sessiyani bekor qilish', () => {
    const SESSION = '00000000-0000-4000-8000-00000000f5e5';

    const sessionAward = (key: string, amount: number, counts = true) =>
      service.award({
        userId: USER,
        code: AcornCode.ACTIVE_MINUTE,
        amount,
        idempotencyKey: key,
        countsForLeaderboard: counts,
        dayKey: '2026-10-14',
        sessionId: SESSION,
      });

    it('barcha yozuvlar teskari yozuv bilan qaytadi', async () => {
      if (skipIfNoDb()) return;
      await sessionAward('S:1', 10);
      await sessionAward('S:2', 5);

      const reversed = await service.reverseSession(SESSION, 'anti-cheat');

      // Yozuvlar soni va yong'oq miqdori boshqa-boshqa:
      // operatorga ko'rsatiladigani — yong'oq.
      expect(reversed).toEqual({ entries: 2, acorns: 15 });
      await expect(service.balance(USER)).resolves.toBe(0);
    });

    // Reytingdan olib tashlanishi kerak bo'lgan ball o'rnida
    // qolmasligi uchun bayroq asl yozuvdan nusxalanadi (§3.5).
    it('countsForLeaderboard asl yozuvdan nusxalanadi', async () => {
      if (skipIfNoDb()) return;
      await sessionAward('S:lb', 7, false);

      await service.reverseSession(SESSION, 'anti-cheat');

      const [row] = await dataSource.query(
        `SELECT counts_for_leaderboard AS flag FROM acorn_ledger
          WHERE user_id = $1 AND code = 'SESSION_REVERSAL'`,
        [USER],
      );
      expect(row.flag).toBe(false);
    });

    it('ikki marta bekor qilinsa ikki baravar yechilmaydi', async () => {
      if (skipIfNoDb()) return;
      await sessionAward('S:1', 10);

      await service.reverseSession(SESSION, 'birinchi');
      const second = await service.reverseSession(SESSION, 'ikkinchi');

      expect(second).toEqual({ entries: 0, acorns: 0 });
      await expect(service.balance(USER)).resolves.toBe(0);
    });

    it('teskari yozuv aslga ishora qiladi', async () => {
      if (skipIfNoDb()) return;
      await sessionAward('S:1', 10);

      await service.reverseSession(SESSION, 'anti-cheat');

      const [row] = await dataSource.query(
        `SELECT r.amount, o.code AS original_code
           FROM acorn_ledger r JOIN acorn_ledger o ON o.id = r.reverses_id
          WHERE r.code = 'SESSION_REVERSAL' AND r.user_id = $1`,
        [USER],
      );
      expect(row.amount).toBe(-10);
      expect(row.original_code).toBe('ACTIVE_MINUTE');
    });
  });
});
