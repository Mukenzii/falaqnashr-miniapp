import { DataSource } from 'typeorm';
import { REGIONS_DEFAULT } from '@modules/settings/defaults/regions.defaults';
import { config as loadEnv } from 'dotenv';
import { AcornLedger } from '@modules/gamification/acorn-ledger.entity';
import { FriendsChampionService } from './friends-champion.service';
import { LeaderboardAward } from './leaderboard-award.entity';
import { LeaderboardAwardService } from './leaderboard-award.service';
import { Friendship } from './friendship.entity';
import { LeaderboardCloseService } from './leaderboard-close.service';
import { LeaderboardPeriodRow, LeaderboardPeriodStatus } from './leaderboard-period.entity';
import { LeaderboardWinner } from './leaderboard-winner.entity';
import { LeaderboardService } from './leaderboard.service';
import { parseLeaderboardRules } from './leaderboard-settings';
import { parsePrizeRules } from './prize-settings';
import { PrizesService } from './prizes.service';

loadEnv();

/**
 * Avtomatik e'lon (`requiresReview: false`) va do'stlar
 * chempionlari — haqiqiy bazada.
 *
 * Nega mock yetmaydi: ikkala yo'l ham uchta jadval orasidagi
 * kelishuvda (`leaderboard_periods` ↔ `leaderboard_winners` ↔
 * `leaderboard_awards`) va takrorlanmaslik unikal indekslarga
 * tayanadi. Mock'da "ikkinchi yurish takrorlamaydi" degan asosiy
 * va'da umuman sinalmasdi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USERS = {
  /** Do'stlar guruhining chempioni. */
  champion: '00000000-0000-4000-8000-00000000e201',
  mate1: '00000000-0000-4000-8000-00000000e202',
  mate2: '00000000-0000-4000-8000-00000000e203',
  /** Ochkosi ko'p, lekin guruhi kichik. */
  lonely: '00000000-0000-4000-8000-00000000e204',
  lonelyMate: '00000000-0000-4000-8000-00000000e205',
};
const IDS = Object.values(USERS);

/** 2024-03-14 — payshanba, ya'ni 2024-W11 ichida. */
const DAY = '2024-03-14';
const WEEK_KEY = '2024-W11';
/** Ish 2024-03-20 da ishga tushgandek: o'tgan hafta — 2024-W11. */
const NOW = new Date('2024-03-20T07:00:00Z');

/** Avtomatik global jadval: 1-o'ringa nishon, ko'rib chiqishsiz. */
const AUTO_PRIZES = {
  tables: [
    {
      scope: 'GLOBAL',
      period: 'WEEK',
      isEnabled: true,
      title: { uz: 'Haftalik' },
      requiresReview: false,
      reviewDeadlineDays: 3,
      tiers: [
        {
          rankFrom: 1,
          rankTo: 1,
          kind: 'BADGE',
          title: { uz: '«Hafta qahramoni» nishoni' },
          rewards: [{ type: 'BADGE', badgeCode: 'WEEK_HERO' }],
        },
      ],
    },
    {
      scope: 'FRIENDS',
      period: 'WEEK',
      isEnabled: true,
      title: { uz: "Do'stlar chempioni" },
      requiresReview: false,
      reviewDeadlineDays: 3,
      autoAward: { minParticipants: 3, minPoints: 50, minMinutes: 10 },
      tiers: [
        {
          rankFrom: 1,
          rankTo: 1,
          kind: 'BADGE',
          title: { uz: "«Do'stlar chempioni» nishoni" },
          rewards: [{ type: 'BADGE', badgeCode: 'FRIENDS_CHAMPION' }],
        },
      ],
    },
  ],
};

/** `regions` sozlamasi — standart ro'yxat bilan. */
const regionsStub = {
  all: async () => REGIONS_DEFAULT,
  selectable: async () => REGIONS_DEFAULT.filter((region) => region.isActive),
  find: async (code: string | null) =>
    REGIONS_DEFAULT.find((region) => region.code === code) ?? null,
  snapshotName: (region: { name: { uz: string } }) => region.name.uz,
};

describe("Avtomatik e'lon va do'stlar chempionlari (baza bilan)", () => {
  let dataSource: DataSource;
  let close: LeaderboardCloseService;
  let friends: FriendsChampionService;
  let available = true;
  const suiteStart = new Date();

  const settings = {
    getLeaderboards: jest.fn(async () => parseLeaderboardRules(undefined)),
    getPrizes: jest.fn(async () => parsePrizeRules(AUTO_PRIZES)),
  };
  const audit = { record: jest.fn() };
  const ledger = { award: jest.fn(async () => ({ awarded: true, amount: 0 })) };
  const celebrations = { emit: jest.fn(async () => null) };
  const subscriptions = { grantRewardDays: jest.fn(), getActive: jest.fn() };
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

    for (const [index, id] of IDS.entries()) {
      await dataSource.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
         VALUES ($1, $2, $3, 'USER', true, now(), now())
         ON CONFLICT DO NOTHING`,
        [id, `+99800000${String(400 + index)}`, `Sinov ${index}`],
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
    const awardsService = new LeaderboardAwardService(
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
    friends = new FriendsChampionService(
      dataSource.getRepository(LeaderboardPeriodRow),
      dataSource.getRepository(LeaderboardWinner),
      dataSource.getRepository(Friendship),
      dataSource,
      leaderboards,
      prizes,
      settings as never,
      awardsService,
      audit as never,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [IDS]);
    await dataSource.destroy();
  });

  async function cleanup() {
    await dataSource.query('DELETE FROM acorn_ledger WHERE user_id = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM daily_activity WHERE user_id = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM activity_sessions WHERE user_id = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM friendships WHERE user_id = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM leaderboard_periods WHERE created_at >= $1', [suiteStart]);
    await dataSource.query('DELETE FROM user_badges WHERE user_id = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM user_rewards WHERE user_id = ANY($1)', [IDS]);
  }

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
    audit.record.mockClear();
    celebrations.emit.mockClear();
  });

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  async function points(userId: string, amount: number, validMinutes = 30) {
    await dataSource.query(
      `INSERT INTO acorn_ledger
         (user_id, code, amount, idempotency_key, day_key, counts_for_leaderboard, created_at)
       VALUES ($1, 'ACTIVE_MINUTE', $2, $3, $4, true, now())`,
      [userId, amount, `AUTO:${userId}:${Math.random()}`, DAY],
    );
    await dataSource.query(
      `INSERT INTO daily_activity (user_id, day_key, valid_minutes, reading_seconds)
       VALUES ($1, $2, $3, $3 * 60)
       ON CONFLICT (user_id, day_key) DO UPDATE SET valid_minutes = $3`,
      [userId, DAY, validMinutes],
    );
  }

  /** Do'stlik ikki tomonlama — ikkita qator. */
  async function befriend(a: string, b: string) {
    await dataSource.query(
      `INSERT INTO friendships (user_id, friend_id, source)
       VALUES ($1, $2, 'INVITE'), ($2, $1, 'INVITE')
       ON CONFLICT DO NOTHING`,
      [a, b],
    );
  }

  async function flagSession(userId: string) {
    await dataSource.query(
      `INSERT INTO activity_sessions
         (user_id, client_session_id, book_id, format, started_at, accepted_seconds,
          raw_seconds, flags)
       SELECT $1, $2, b.id, 'EBOOK', $3::timestamptz, 600, 600, ARRAY['ROUND_THE_CLOCK']
         FROM books b LIMIT 1`,
      [userId, `auto-${Math.random()}`, `${DAY}T10:00:00Z`],
    );
  }

  async function weekPeriod(scope: 'GLOBAL' | 'FRIENDS'): Promise<any> {
    const [row] = await dataSource.query(
      `SELECT * FROM leaderboard_periods
        WHERE scope = $1 AND period = 'WEEK' AND period_key = $2`,
      [scope, WEEK_KEY],
    );
    return row;
  }

  async function awardRows(): Promise<any[]> {
    return dataSource.query(
      `SELECT * FROM leaderboard_awards WHERE user_id = ANY($1) ORDER BY created_at`,
      [IDS],
    );
  }

  describe("global avtomatik e'lon", () => {
    it('davr yopilishi bilan sovrin beriladi, operator kerak emas', async () => {
      if (skipIfNoDb()) return;
      await points(USERS.champion, 300);
      await points(USERS.mate1, 200);

      const result = await close.closeDue(NOW);
      expect(result.awards).toBe(1);
      expect(result.escalated).toBe(0);

      const period = await weekPeriod('GLOBAL');
      expect(period.status).toBe(LeaderboardPeriodStatus.ANNOUNCED);
      // Tizim e'lon qildi — operator yo'q.
      expect(period.announced_by).toBeNull();
      expect(period.announced_at).not.toBeNull();

      const awards = await awardRows();
      expect(awards).toHaveLength(1);
      expect(awards[0].user_id).toBe(USERS.champion);
      expect(awards[0].rank).toBe(1);

      const badges = await dataSource.query(
        `SELECT code, source FROM user_badges WHERE user_id = $1`,
        [USERS.champion],
      );
      expect(badges).toEqual([{ code: 'WEEK_HERO', source: 'PRIZE' }]);
    });

    it("signalli g'olib avtomatik o‘tmaydi — davr ko‘rib chiqishga yuboriladi", async () => {
      if (skipIfNoDb()) return;
      await points(USERS.champion, 300);
      await points(USERS.mate1, 200);
      await flagSession(USERS.champion);

      const result = await close.closeDue(NOW);
      expect(result.awards).toBe(0);
      expect(result.escalated).toBe(1);

      const period = await weekPeriod('GLOBAL');
      expect(period.status).toBe(LeaderboardPeriodStatus.IN_REVIEW);
      // Jadval nusxasi `false` edi, lekin bu davr endi haqiqatan
      // ko'rib chiqishni talab qiladi.
      expect(period.requires_review).toBe(true);
      expect(period.review_deadline).not.toBeNull();
      expect(await awardRows()).toHaveLength(0);
    });

    it("avtomatik e'lon audit jurnaliga tushadi", async () => {
      if (skipIfNoDb()) return;
      await points(USERS.champion, 300);
      await points(USERS.mate1, 200);

      await close.closeDue(NOW);
      // Operatorsiz berilgan sovrin ham izsiz qolmasin.
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: null,
          action: 'LEADERBOARD_ANNOUNCE',
          entityLabel: WEEK_KEY,
          after: { automatic: true, awardsCreated: 1 },
        }),
      );
    });

    it('ikkinchi yurish sovrinni takrorlamaydi', async () => {
      if (skipIfNoDb()) return;
      await points(USERS.champion, 300);
      await points(USERS.mate1, 200);

      await close.closeDue(NOW);
      const again = await close.closeDue(NOW);
      expect(again.closed).toBe(0);
      expect(again.awards).toBe(0);
      expect(await awardRows()).toHaveLength(1);
    });
  });

  describe("do'stlar chempionlari", () => {
    it('o‘z guruhida birinchi bo‘lganga nishon beriladi', async () => {
      if (skipIfNoDb()) return;
      await points(USERS.champion, 300);
      await points(USERS.mate1, 200);
      await points(USERS.mate2, 100);
      await befriend(USERS.champion, USERS.mate1);
      await befriend(USERS.champion, USERS.mate2);

      // Server bir necha kun o'chiq turgan bo'lishi mumkin, shuning
      // uchun ish bir nechta haftani ko'radi — nishon esa faqat
      // ma'lumot bor haftada beriladi.
      const result = await friends.awardDue(NOW);
      expect(result.awards).toBe(1);

      const period = await weekPeriod('FRIENDS');
      expect(period.status).toBe(LeaderboardPeriodStatus.ANNOUNCED);
      expect(period.announced_by).toBeNull();

      const awards = await awardRows();
      expect(awards).toHaveLength(1);
      expect(awards[0].user_id).toBe(USERS.champion);
      expect(awards[0].scope).toBe('FRIENDS');
      expect(awards[0].period_key).toBe(WEEK_KEY);
      // Ishtirokchilar — **o'z** ro'yxatidagi odamlar soni.
      expect(awards[0].participants).toBe(3);

      const badges = await dataSource.query(`SELECT code FROM user_badges WHERE user_id = $1`, [
        USERS.champion,
      ]);
      expect(badges).toEqual([{ code: 'FRIENDS_CHAMPION' }]);
    });

    it('guruh kichik bo‘lsa nishon berilmaydi', async () => {
      if (skipIfNoDb()) return;
      await points(USERS.lonely, 900);
      await points(USERS.lonelyMate, 100);
      await befriend(USERS.lonely, USERS.lonelyMate);

      const result = await friends.awardDue(NOW);
      expect(result.awards).toBe(0);
      // Hafta baribir "ko'rilgan" deb belgilanadi: aks holda ish
      // har kecha o'sha haftani qaytadan hisoblab yurardi.
      const period = await weekPeriod('FRIENDS');
      expect(period.status).toBe(LeaderboardPeriodStatus.CLOSED);
      expect(await awardRows()).toHaveLength(0);
    });

    it('ikkinchi o‘rindagi do‘st nishon olmaydi', async () => {
      if (skipIfNoDb()) return;
      await points(USERS.champion, 300);
      await points(USERS.mate1, 200);
      await points(USERS.mate2, 100);
      await befriend(USERS.champion, USERS.mate1);
      await befriend(USERS.champion, USERS.mate2);

      await friends.awardDue(NOW);
      const awards = await awardRows();
      expect(awards.map((row) => row.user_id)).toEqual([USERS.champion]);
    });

    it('ochkosi yetmaganga nishon berilmaydi', async () => {
      if (skipIfNoDb()) return;
      // Eng kam shart — 50 ochko.
      await points(USERS.champion, 40);
      await points(USERS.mate1, 20);
      await points(USERS.mate2, 10);
      await befriend(USERS.champion, USERS.mate1);
      await befriend(USERS.champion, USERS.mate2);

      const result = await friends.awardDue(NOW);
      expect(result.awards).toBe(0);
      expect(await awardRows()).toHaveLength(0);
    });

    it("daqiqasi yetmagan do'st ishtirokchi hisoblanmaydi (#29.2)", async () => {
      if (skipIfNoDb()) return;
      // `minMinutesToAppear` do'stlar reytingida 0 ga tushdi —
      // yangi do'st ro'yxatda ko'rinishi uchun. Sovrin sharti esa
      // `autoAward.minMinutes` (10) dan o'qiladi, shuning uchun
      // 2 daqiqa o'qigan do'st ishtirokchi bo'lmaydi va guruh
      // uchta odamga yetmaydi.
      await points(USERS.champion, 300);
      await points(USERS.mate1, 200);
      await points(USERS.mate2, 100, 2);
      await befriend(USERS.champion, USERS.mate1);
      await befriend(USERS.champion, USERS.mate2);

      const result = await friends.awardDue(NOW);

      expect(result.awards).toBe(0);
      expect(await awardRows()).toHaveLength(0);
    });

    it("daqiqasi yetmagan, ochkosi ko'p do'st chempionni to'smaydi (#29.2)", async () => {
      if (skipIfNoDb()) return;
      // Eng xavfli hol: 2 daqiqa o'qib 900 ochko yig'gan do'st
      // (masalan kitob tugatish mukofoti). Reytingda u 1-o'rinda
      // turardi va **hech kim** chempion bo'lmasdi.
      await points(USERS.champion, 300);
      await points(USERS.mate1, 200);
      await points(USERS.mate2, 150);
      await points(USERS.lonely, 900, 2);
      await befriend(USERS.champion, USERS.mate1);
      await befriend(USERS.champion, USERS.mate2);
      await befriend(USERS.champion, USERS.lonely);

      const result = await friends.awardDue(NOW);

      expect(result.awards).toBe(1);
      const awards = await awardRows();
      expect(awards.map((row) => row.user_id)).toEqual([USERS.champion]);
      // Daqiqasi yetmagan odam ishtirokchi sanalmaydi.
      expect(awards[0].participants).toBe(3);
    });

    it('signalli chempion o‘tkazib yuboriladi', async () => {
      if (skipIfNoDb()) return;
      await points(USERS.champion, 300);
      await points(USERS.mate1, 200);
      await points(USERS.mate2, 100);
      await befriend(USERS.champion, USERS.mate1);
      await befriend(USERS.champion, USERS.mate2);
      await flagSession(USERS.champion);

      // Bu yerda operator ko'rib chiqishi yo'q, shuning uchun
      // shubhali chempion nishon olmaydi (§5.4).
      const result = await friends.awardDue(NOW);
      expect(result.awards).toBe(0);
      expect(await awardRows()).toHaveLength(0);
    });

    it('uzilib qolgan hafta keyingi yurishda davom etadi', async () => {
      if (skipIfNoDb()) return;
      await points(USERS.champion, 300);
      await points(USERS.mate1, 200);
      await points(USERS.mate2, 100);
      await befriend(USERS.champion, USERS.mate1);
      await befriend(USERS.champion, USERS.mate2);

      // Sovrinlar bo'laklab beriladi, ya'ni yurish o'rtasida
      // uzilsa davr `CLOSED` holatida chempionlar bilan qoladi.
      // Shu holatni qo'lda yasaymiz: sovrinlarni o'chirib,
      // davrni orqaga qaytaramiz.
      await friends.awardDue(NOW);
      await dataSource.query('DELETE FROM leaderboard_awards WHERE user_id = ANY($1)', [IDS]);
      await dataSource.query('DELETE FROM user_badges WHERE user_id = ANY($1)', [IDS]);
      await dataSource.query(
        `UPDATE leaderboard_periods
            SET status = 'CLOSED', announced_at = NULL
          WHERE scope = 'FRIENDS' AND period = 'WEEK' AND period_key = $1`,
        [WEEK_KEY],
      );

      const result = await friends.awardDue(NOW);
      expect(result.awards).toBe(1);

      const period = await weekPeriod('FRIENDS');
      expect(period.status).toBe(LeaderboardPeriodStatus.ANNOUNCED);
      const awards = await awardRows();
      expect(awards).toHaveLength(1);
      // Ishtirokchilar soni g'olib qatoridan o'qiladi — xotirada
      // qolmagani uchun ham to'g'ri bo'lishi kerak.
      expect(awards[0].participants).toBe(3);
    });

    it('ikkinchi yurish nishonni takrorlamaydi', async () => {
      if (skipIfNoDb()) return;
      await points(USERS.champion, 300);
      await points(USERS.mate1, 200);
      await points(USERS.mate2, 100);
      await befriend(USERS.champion, USERS.mate1);
      await befriend(USERS.champion, USERS.mate2);

      await friends.awardDue(NOW);
      const again = await friends.awardDue(NOW);
      expect(again).toEqual({ weeks: 0, awards: 0 });
      expect(await awardRows()).toHaveLength(1);
    });
  });
});
