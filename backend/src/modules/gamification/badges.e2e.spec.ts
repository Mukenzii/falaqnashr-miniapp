import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { BadgeProgressService } from './badge-progress.service';
import { BadgeRarityService } from './badge-rarity.service';
import { GamificationSettingsService } from './gamification-settings.service';
import { BadgeConditionType, BadgeRule, parseBadgeRules } from './badge-rules';
import { UserBadge } from './user-badge.entity';
import { UserGamification } from './user-gamification.entity';

loadEnv();

/**
 * Nishon o'lchovlari va kamyobligining **haqiqiy bazadagi** xulqi.
 *
 * Nega mock yetmaydi: har o'lchov xom SQL — tungi oynaning yarim
 * tundan o'tishi, `distinctNights` guruhlashi va kamyoblik
 * `INSERT … ON CONFLICT` i mock'da shunchaki chaqiruvlar sanog'i
 * bo'lib qolardi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USER = '00000000-0000-4000-8000-00000000c1a4';
const OTHER = '00000000-0000-4000-8000-00000000c1a5';
const PHONES = ['+998000000005', '+998000000006'];

function badge(partial: Partial<BadgeRule> & { conditionType: BadgeConditionType }): BadgeRule {
  const { badges } = parseBadgeRules([
    {
      code: 'TEST',
      name: { uz: 'Sinov' },
      description: { uz: 'Sinov' },
      target: 1,
      conditionParams: {},
      ...partial,
    },
  ]);
  return badges[0];
}

describe('Nishon o‘lchovlari (baza bilan)', () => {
  let dataSource: DataSource;
  let progress: BadgeProgressService;
  let rarity: BadgeRarityService;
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
      console.error('Bazaga ulanib bo‘lmadi — nishon testlari o‘tkazib yuborildi:', error);
      available = false;
      return;
    }

    for (const [index, id] of [USER, OTHER].entries()) {
      await dataSource.query(
        `INSERT INTO users (id, phone, role, "isActive", created_at, updated_at)
         VALUES ($1, $2, 'USER', true, now(), now())
         ON CONFLICT DO NOTHING`,
        [id, PHONES[index]],
      );
    }

    // Marafon shartini `yearly-challenge.spec.ts` sinaydi;
    // bu yerda sinov mavzusi — SQL o'lchovlari.
    const settings = {
      getYearlyChallenge: async () => ({ year: 2026, defaultTargetBooks: 24 }),
    } as unknown as GamificationSettingsService;
    progress = new BadgeProgressService(dataSource, settings);
    rarity = new BadgeRarityService(dataSource.getRepository(UserBadge));
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [[USER, OTHER]]);
    await dataSource.destroy();
  });

  const cleanup = async () => {
    await dataSource.query('DELETE FROM activity_sessions WHERE user_id = ANY($1)', [
      [USER, OTHER],
    ]);
    await dataSource.query('DELETE FROM daily_activity WHERE user_id = ANY($1)', [[USER, OTHER]]);
    await dataSource.query('DELETE FROM user_badges WHERE user_id = ANY($1)', [[USER, OTHER]]);
    await dataSource.query('DELETE FROM badge_rarity');
  };

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
  });

  const skipIfNoDb = () => {
    if (!available) {
      console.warn('ALLOW_DB_SPEC=1 berilmagan — nishon testlari o‘tkazib yuborildi.');
    }
    return !available;
  };

  /** Toshkent vaqtida boshlangan yopiq sessiya. */
  const session = (user: string, localTime: string, acceptedSeconds = 600) =>
    dataSource.query(
      `INSERT INTO activity_sessions
         (id, user_id, book_id, format, client_session_id, started_at,
          accepted_seconds, raw_seconds, pages_valid, flags, last_seq, acorns_earned,
          created_at, updated_at)
       VALUES (gen_random_uuid(), $1, (SELECT id FROM books LIMIT 1), 'EBOOK', $2,
               ($3::timestamp AT TIME ZONE 'Asia/Tashkent'), $4, $4, 0, '{}', 1, 0, now(), now())`,
      [user, `s-${Math.random()}`, localTime, acceptedSeconds],
    );

  const state = { streakBest: 0 } as UserGamification;

  describe('tungi oyna', () => {
    const nightReader = badge({
      conditionType: 'SESSIONS_AFTER_TIME',
      conditionParams: { time: '22:00', distinctNights: true },
      target: 5,
    });

    it('yarim tundan o‘tadi: 23:30 ham, 01:30 ham sanaladi', async () => {
      if (skipIfNoDb()) return;

      // Faqat `>= 22:00` deb qaralsa, 01:30 dagi eng tipik tungi
      // o'qish umuman sanalmasdi.
      await session(USER, '2026-10-01 23:30');
      await session(USER, '2026-10-03 01:30');

      const measured = await progress.measure(USER, [nightReader], state);
      expect([...measured.values()][0]).toBe(2);
    });

    it('bir kechadagi ikki sessiya bitta hisoblanadi (Q2)', async () => {
      if (skipIfNoDb()) return;

      await session(USER, '2026-10-01 23:30');
      await session(USER, '2026-10-01 23:50');
      // 03:00 chegarasigacha — hamon o'sha kecha.
      await session(USER, '2026-10-02 02:00');

      const measured = await progress.measure(USER, [nightReader], state);
      expect([...measured.values()][0]).toBe(1);
    });

    it('kunduzgi sessiya sanalmaydi', async () => {
      if (skipIfNoDb()) return;

      await session(USER, '2026-10-01 14:00');
      const measured = await progress.measure(USER, [nightReader], state);
      expect([...measured.values()][0]).toBe(0);
    });

    it('qabul qilinmagan vaqtli sessiya sanalmaydi', async () => {
      if (skipIfNoDb()) return;

      // Anti-cheat butun oraliqni rad etgan sessiya.
      await session(USER, '2026-10-01 23:30', 0);
      const measured = await progress.measure(USER, [nightReader], state);
      expect([...measured.values()][0]).toBe(0);
    });
  });

  describe('tonggi oyna', () => {
    const earlyBird = badge({
      conditionType: 'SESSIONS_BEFORE_TIME',
      conditionParams: { time: '07:00' },
      target: 5,
    });

    it('03:00–07:00 oralig‘i sanaladi', async () => {
      if (skipIfNoDb()) return;

      await session(USER, '2026-10-01 05:00');
      const measured = await progress.measure(USER, [earlyBird], state);
      expect([...measured.values()][0]).toBe(1);
    });

    it('01:00 dagi sessiya tonggi emas — o‘tgan kunning kechasi', async () => {
      if (skipIfNoDb()) return;

      await session(USER, '2026-10-01 01:00');
      const measured = await progress.measure(USER, [earlyBird], state);
      expect([...measured.values()][0]).toBe(0);
    });
  });

  describe('o‘lchab bo‘lmaydigan shartlar', () => {
    // `HIGHLIGHTS_COUNT` bu ro'yxatdan **chiqdi**: iqtiboslar
    // moduli (§3.26) ledgerdan o'lchaydi.
    const unmeasurable: BadgeConditionType[] = ['LEADERBOARD_RANK'];

    it.each(unmeasurable)('%s — null, nol emas', async (conditionType) => {
      if (skipIfNoDb()) return;

      // Nol "shart bajarilmadi" degani bo'lardi va ilovada
      // "0/25" progress ko'rinib, foydalanuvchi nishonni yig'ib
      // borayotgandek o'ylardi.
      const measured = await progress.measure(USER, [badge({ conditionType, target: 25 })], state);
      expect([...measured.values()][0]).toBeNull();
    });

    it('marafon endi o‘lchanadi — yakunlanmaganda 0', async () => {
      if (skipIfNoDb()) return;

      // Ilgari `null` edi (manba yo'q); endi ledger bo'yicha
      // hisoblanadi, ya'ni "bajarilmadi" ni `0` bildiradi.
      const measured = await progress.measure(
        USER,
        [badge({ conditionType: 'YEARLY_CHALLENGE_DONE', target: 1 })],
        state,
      );
      expect([...measured.values()][0]).toBe(0);
    });

    it('`time` parametri yaroqsiz bo‘lsa ham null', async () => {
      if (skipIfNoDb()) return;

      const measured = await progress.measure(
        USER,
        [badge({ conditionType: 'SESSIONS_AFTER_TIME', conditionParams: { time: '25:00' } })],
        state,
      );
      expect([...measured.values()][0]).toBeNull();
    });
  });

  describe('kamyoblik', () => {
    // Kamyoblik — **global** agregat (butun jadval bo'yicha),
    // shuning uchun testlar bazadagi boshqa qatorlarni o'chira
    // olmaydi. Yechim: hech kimda bo'lmagan kod va maxrajni
    // bazadan o'lchab olish.
    const CODE = 'ZZ_TEST_RARE';

    const activeUsers = async (): Promise<number> => {
      const [row] = await dataSource.query(
        `SELECT COUNT(DISTINCT user_id)::int AS total FROM daily_activity`,
      );
      return Number(row.total);
    };

    const activity = (user: string, dayKey: string) =>
      dataSource.query(
        `INSERT INTO daily_activity (user_id, day_key, valid_minutes, reading_seconds)
         VALUES ($1, $2, 10, 600)
         ON CONFLICT (user_id, day_key) DO NOTHING`,
        [user, dayKey],
      );

    const owns = (user: string) =>
      dataSource.query(
        `INSERT INTO user_badges (user_id, code, reward_acorns) VALUES ($1, $2, 20)`,
        [user, CODE],
      );

    it('foiz = egalari / faol foydalanuvchilar', async () => {
      if (skipIfNoDb()) return;

      await activity(USER, '2026-10-01');
      await activity(OTHER, '2026-10-01');
      await owns(USER);

      await rarity.recompute();
      const expected = Math.round((1 * 100) / (await activeUsers()));
      expect((await rarity.percents()).get(CODE)).toBe(expected);
    });

    it('egalari ko‘paysa foiz oshadi', async () => {
      if (skipIfNoDb()) return;

      await activity(USER, '2026-10-01');
      await activity(OTHER, '2026-10-01');
      await owns(USER);
      await rarity.recompute();
      const first = (await rarity.percents()).get(CODE)!;

      await owns(OTHER);
      await rarity.recompute();
      // Eski qiymat ustiga yoziladi, yoniga qo'shilmaydi.
      expect((await rarity.percents()).get(CODE)).toBeGreaterThan(first);
    });

    it('faollik ko‘rsatmagan foydalanuvchi maxrajga kirmaydi', async () => {
      if (skipIfNoDb()) return;

      // `OTHER` nishonga ega, lekin hech narsa o'qimagan:
      // ro'yxatdan o'tib tashlab ketganlar kiritilsa, har nishon
      // sun'iy ravishda kamyob ko'rinardi.
      await activity(USER, '2026-10-01');
      await owns(USER);
      await owns(OTHER);

      const before = await activeUsers();
      await rarity.recompute();
      expect(await activeUsers()).toBe(before);
      // `OTHER` suratga ham kirmaydi: surat va maxraj bir xil
      // populyatsiyadan olinadi, aks holda nisbat 100% dan
      // oshib ketardi.
      expect((await rarity.percents()).get(CODE)).toBe(Math.round((1 * 100) / before));
    });
  });

  describe('takroriy ochilish', () => {
    it('bir xil nishon ikkinchi marta yozilmaydi', async () => {
      if (skipIfNoDb()) return;

      await dataSource.query(
        `INSERT INTO user_badges (user_id, code, reward_acorns) VALUES ($1, 'FIRST_STEP', 20)`,
        [USER],
      );
      const second = await dataSource.query(
        `INSERT INTO user_badges (user_id, code, reward_acorns) VALUES ($1, 'FIRST_STEP', 20)
         ON CONFLICT (user_id, code) DO NOTHING RETURNING code`,
        [USER],
      );
      expect(second).toHaveLength(0);
    });
  });
});
