import { DataSource } from 'typeorm';
import { REGIONS_DEFAULT } from '@modules/settings/defaults/regions.defaults';
import { config as loadEnv } from 'dotenv';
import { AcornLedger } from '@modules/gamification/acorn-ledger.entity';
import { toDayKey } from '@modules/gamification/day-key';
import { Friendship } from './friendship.entity';
import { LeaderboardService } from './leaderboard.service';
import { PrizesService } from './prizes.service';
import { parseLeaderboardRules } from './leaderboard-settings';
import { parsePrizeRules } from './prize-settings';

loadEnv();

/**
 * Reyting so'rovining **haqiqiy bazadagi** yo'li.
 *
 * Nega mock yetmaydi: butun mantiqning yarmi SQL ichida —
 * `FILTER` bilan hisoblangan kechagi ochko, `day_key` oralig'i,
 * chetlatish muddati va `HIDDEN` filtri. Mock'li test
 * QueryBuilder'ni ham, Postgres turlarini ham soxtalashtiradi va
 * ustun nomidagi xatoni ko'rsatmaydi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USERS = {
  top: '00000000-0000-4000-8000-00000000b001',
  mid: '00000000-0000-4000-8000-00000000b002',
  low: '00000000-0000-4000-8000-00000000b003',
  hidden: '00000000-0000-4000-8000-00000000b004',
  banned: '00000000-0000-4000-8000-00000000b005',
};

const NAMES: Record<string, string> = {
  [USERS.top]: 'Dilnoza Karimova',
  [USERS.mid]: 'Sardor Aliyev',
  [USERS.low]: 'Madina Yusupova',
  [USERS.hidden]: 'Yashirin Foydalanuvchi',
  [USERS.banned]: 'Chetlatilgan Foydalanuvchi',
};

/** `regions` sozlamasi — standart ro'yxat bilan. */
const regionsStub = {
  all: async () => REGIONS_DEFAULT,
  selectable: async () => REGIONS_DEFAULT.filter((region) => region.isActive),
  find: async (code: string | null) =>
    REGIONS_DEFAULT.find((region) => region.code === code) ?? null,
  snapshotName: (region: { name: { uz: string } }) => region.name.uz,
};

describe('Reyting (baza bilan)', () => {
  let dataSource: DataSource;
  let service: LeaderboardService;
  let available = true;

  /**
   * Sinov **o'tmishdagi** davrda ishlaydi.
   *
   * Global reyting butun jadvalni ko'radi, ya'ni dev bazasidagi
   * boshqa yozuvlar natijani buzardi. 2024-yil marti bo'sh va
   * bo'sh qoladi: hech qanday joniy oqim u yerga yozmaydi.
   */
  const DAY = '2024-03-14';
  const PERIOD = { scope: 'GLOBAL', period: 'MONTH', periodKey: '2024-03' } as const;
  const FRIENDS_PERIOD = { scope: 'FRIENDS', period: 'MONTH', periodKey: '2024-03' } as const;

  const settings = {
    getLeaderboards: jest.fn(async () => parseLeaderboardRules(undefined)),
    getPrizes: jest.fn(async () => parsePrizeRules(undefined)),
  };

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
        [id, `+99800000${String(100 + index)}`, NAMES[id]],
      );
    }

    service = new LeaderboardService(
      dataSource.getRepository(AcornLedger),
      dataSource.getRepository(Friendship),
      settings as never,
      new PrizesService(settings as never),
      regionsStub as never,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    const ids = Object.values(USERS);
    await dataSource.query('DELETE FROM acorn_ledger WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM daily_activity WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM friendships WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [ids]);
    await dataSource.destroy();
  });

  beforeEach(async () => {
    if (!available) return;
    const ids = Object.values(USERS);
    await dataSource.query('DELETE FROM acorn_ledger WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM daily_activity WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM friendships WHERE user_id = ANY($1)', [ids]);
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = ANY($1)', [ids]);
    settings.getLeaderboards.mockImplementation(async () => parseLeaderboardRules(undefined));
  });

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  /** Ochko yozuvi; `counts` — reytingga kiradimi. */
  async function award(
    userId: string,
    amount: number,
    options: { dayKey?: string; counts?: boolean; code?: string; at?: string } = {},
  ) {
    await dataSource.query(
      `INSERT INTO acorn_ledger
         (user_id, code, amount, idempotency_key, day_key, counts_for_leaderboard, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        userId,
        options.code ?? 'ACTIVE_MINUTE',
        amount,
        `LBTEST:${userId}:${Math.random()}`,
        options.dayKey ?? DAY,
        options.counts ?? true,
        options.at ?? new Date().toISOString(),
      ],
    );
  }

  /** Davrda yetarli daqiqa — `minMinutesToAppear` (standart 10). */
  async function minutes(userId: string, value: number, dayKey = DAY) {
    await dataSource.query(
      `INSERT INTO daily_activity (user_id, day_key, valid_minutes, reading_seconds)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, day_key) DO UPDATE SET valid_minutes = EXCLUDED.valid_minutes`,
      [userId, dayKey, value, value * 60],
    );
  }

  async function gamification(userId: string, fields: Record<string, unknown>) {
    const keys = Object.keys(fields);
    const sets = keys.map((key, i) => `${key} = $${i + 2}`).join(', ');
    await dataSource.query(
      `INSERT INTO user_gamification (user_id) VALUES ($1::uuid)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    );
    await dataSource.query(`UPDATE user_gamification SET ${sets} WHERE user_id = $1::uuid`, [
      userId,
      ...keys.map((key) => fields[key]),
    ]);
  }

  it('ochko bo‘yicha tartiblaydi va o‘rin beradi', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.top, 300);
    await award(USERS.mid, 200);
    await minutes(USERS.top, 30);
    await minutes(USERS.mid, 30);

    const view = await service.view(USERS.mid, PERIOD);

    expect(view.items.map((item) => [item.rank, item.points])).toEqual([
      [1, 300],
      [2, 200],
    ]);
    expect(view.me).toMatchObject({ rank: 2, points: 200 });
    expect(view.participants).toBe(2);
  });

  it('reytingga kirmaydigan yozuv ochkoga qo‘shilmaydi', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.top, 100);
    await award(USERS.top, 1000, { counts: false, code: 'LEADERBOARD_PRIZE' });
    await minutes(USERS.top, 30);

    const view = await service.view(USERS.top, PERIOD);

    expect(view.me.points).toBe(100);
  });

  it('`HIDDEN` global ro‘yxatda yo‘q, lekin o‘z ochkosini ko‘radi', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.hidden, 500);
    await minutes(USERS.hidden, 30);
    await gamification(USERS.hidden, { leaderboard_visibility: 'HIDDEN' });

    const view = await service.view(USERS.hidden, PERIOD);

    expect(view.items).toHaveLength(0);
    expect(view.me).toMatchObject({ rank: null, points: 500 });
  });

  it('`HIDDEN` do‘stlar reytingida baribir ko‘rinadi (Q5)', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.hidden, 500);
    await minutes(USERS.hidden, 30);
    await gamification(USERS.hidden, { leaderboard_visibility: 'HIDDEN' });
    await dataSource.query(
      `INSERT INTO friendships (user_id, friend_id) VALUES ($1, $2), ($2, $1)`,
      [USERS.top, USERS.hidden],
    );

    const view = await service.view(USERS.hidden, FRIENDS_PERIOD);

    expect(view.items.map((item) => item.userId)).toContain(USERS.hidden);
  });

  it('`ANONYMOUS` ismi shablon bilan almashadi, avatar berilmaydi', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.top, 100);
    await minutes(USERS.top, 30);
    await gamification(USERS.top, { leaderboard_visibility: 'ANONYMOUS' });

    const view = await service.view(USERS.top, PERIOD);

    expect(view.items[0].displayName).toMatchObject({
      uz: expect.stringMatching(/^Kitobxon #\d{6}$/),
    });
    expect(view.items[0].avatarUrl).toBeNull();
    expect(view.items[0].initials).toBe('');
  });

  it('anonim maqsadda ham `userName` bo‘sh qolmaydi', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.top, 300);
    await minutes(USERS.top, 30);
    await gamification(USERS.top, { leaderboard_visibility: 'ANONYMOUS' });
    await award(USERS.mid, 200);
    await minutes(USERS.mid, 30);

    const view = await service.view(USERS.mid, PERIOD);

    expect(view.me.nextTarget).toMatchObject({
      type: 'USER',
      userName: expect.stringMatching(/^Kitobxon #\d{6}$/),
      pointsNeeded: 100,
    });
  });

  it('standart `HIDDEN` bo‘lsa, tanlov qilmaganlar ham ro‘yxatga tushmaydi', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.top, 300);
    await minutes(USERS.top, 30);
    // Ustun `null` — foydalanuvchi hech qachon tanlamagan.
    settings.getLeaderboards.mockImplementation(async () =>
      parseLeaderboardRules({ globalParticipationDefault: 'HIDDEN' }),
    );

    const view = await service.view(USERS.top, PERIOD);

    expect(view.items).toHaveLength(0);
    expect(view.me).toMatchObject({ rank: null, points: 300 });
  });

  it('anonim qatorda haqiqiy `userId` berilmaydi, o‘z qatorida qoladi', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.top, 300);
    await minutes(USERS.top, 30);
    await award(USERS.mid, 200);
    await minutes(USERS.mid, 30);
    settings.getLeaderboards.mockImplementation(async () =>
      parseLeaderboardRules({ globalParticipationDefault: 'ANONYMOUS' }),
    );

    const view = await service.view(USERS.mid, PERIOD);
    const other = view.items.find((item) => !item.isMe);
    const mine = view.items.find((item) => item.isMe);

    // Do'stlar ro'yxati va sharhlar `userId` bilan ismni qaytaradi,
    // ya'ni haqiqiy id qolsa anonimlik bir qo'shilish bilan ochilardi.
    expect(other?.userId).not.toBe(USERS.top);
    expect(other?.userId).toMatch(/^[0-9a-f-]{36}$/);
    expect(mine?.userId).toBe(USERS.mid);
  });

  it('chetlatilgan foydalanuvchi ro‘yxatdan chiqadi, ochkosi saqlanadi', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.banned, 900);
    await minutes(USERS.banned, 30);
    await gamification(USERS.banned, {
      leaderboard_ban_global: true,
      leaderboard_banned_at: new Date(),
    });

    const view = await service.view(USERS.banned, PERIOD);

    expect(view.items).toHaveLength(0);
    expect(view.me).toMatchObject({ rank: null, points: 900 });
  });

  it('muddati o‘tgan chetlatish ta’sir qilmaydi', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.banned, 900);
    await minutes(USERS.banned, 30);
    await gamification(USERS.banned, {
      leaderboard_ban_global: true,
      leaderboard_banned_at: new Date(),
      leaderboard_ban_until: '2020-01-01',
    });

    const view = await service.view(USERS.banned, PERIOD);

    expect(view.me.rank).toBe(1);
  });

  it('`minMinutesToAppear` dan kam o‘qigan ro‘yxatda yo‘q', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.top, 300);
    await minutes(USERS.top, 30);
    await award(USERS.low, 200);
    await minutes(USERS.low, 3);

    const view = await service.view(USERS.low, PERIOD);

    expect(view.items.map((item) => item.userId)).toEqual([USERS.top]);
    expect(view.me).toMatchObject({ rank: null, points: 200 });
  });

  it('do‘stlar reytingi faqat do‘stlar va o‘zimni oladi', async () => {
    if (skipIfNoDb()) return;

    for (const id of [USERS.top, USERS.mid, USERS.low]) {
      await award(id, 100);
      await minutes(id, 30);
    }
    await dataSource.query(
      `INSERT INTO friendships (user_id, friend_id) VALUES ($1, $2), ($2, $1)`,
      [USERS.mid, USERS.top],
    );

    const view = await service.view(USERS.mid, FRIENDS_PERIOD);

    expect(view.items.map((item) => item.userId).sort()).toEqual([USERS.mid, USERS.top].sort());
  });

  it("0 ochkoli do'st ham do'stlar reytingida ko'rinadi (#29.2)", async () => {
    if (skipIfNoDb()) return;

    // Taklif qilgan odam ochko yig'adi, yangi do'st hali hech
    // narsa qilmagan. Ilovada alohida do'stlar ro'yxati yo'q,
    // shuning uchun yangi do'st shu ro'yxatda ko'rinishi shart —
    // aks holda taklif ishlaganini hech qayerdan bilmaydi.
    await award(USERS.mid, 100);
    await minutes(USERS.mid, 30);
    await dataSource.query(
      `INSERT INTO friendships (user_id, friend_id) VALUES ($1, $2), ($2, $1)`,
      [USERS.mid, USERS.low],
    );

    const view = await service.view(USERS.mid, FRIENDS_PERIOD);

    const ids = view.items.map((item) => item.userId);
    expect(ids).toContain(USERS.low);
    // Oxirida: ochko bo'yicha kamayib boradi.
    expect(ids[ids.length - 1]).toBe(USERS.low);

    const zero = view.items[ids.indexOf(USERS.low)];
    expect(zero.points).toBe(0);
    // `rank` beriladi — ilova "—" emas, o'rinni chizadi.
    expect(zero.rank).toBe(2);
    expect(view.participants).toBe(2);
  });

  it('0 ochkoli odam **global** reytingga kirmaydi (#29.2)', async () => {
    if (skipIfNoDb()) return;

    // Do'stlar uchun qilingan o'zgarish global ro'yxatni
    // butun `users` jadvaliga aylantirib yubormasin.
    await award(USERS.top, 100);
    await minutes(USERS.top, 30);
    await minutes(USERS.low, 30); // ochko yo'q, faqat daqiqa

    const view = await service.view(USERS.top, PERIOD);

    expect(view.items.map((item) => item.userId)).toEqual([USERS.top]);
  });

  it("do'stlar reytingida daqiqa chegarasi qo'llanmaydi (#29.2)", async () => {
    if (skipIfNoDb()) return;

    // `minMinutesToAppear` global shovqinni to'sish uchun; do'stlar
    // ro'yxatida u do'stni butunlay ko'rinmas qilardi.
    await award(USERS.mid, 100);
    await minutes(USERS.mid, 30);
    await award(USERS.low, 50);
    await minutes(USERS.low, 2);
    await dataSource.query(
      `INSERT INTO friendships (user_id, friend_id) VALUES ($1, $2), ($2, $1)`,
      [USERS.mid, USERS.low],
    );

    const friends = await service.view(USERS.mid, FRIENDS_PERIOD);
    expect(friends.items.map((item) => item.userId)).toEqual([USERS.mid, USERS.low]);

    // Global'da esa chegara saqlanadi.
    const global = await service.view(USERS.low, PERIOD);
    expect(global.items.map((item) => item.userId)).toEqual([USERS.mid]);
    expect(global.me).toMatchObject({ rank: null, points: 50 });
  });

  it('boshqa davrdagi ochko joriy davrga kirmaydi', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.top, 500, { dayKey: '2024-01-15' });
    await minutes(USERS.top, 30);

    // 2024-03 davrida yanvardagi yozuv ko'rinmaydi.
    expect((await service.view(USERS.top, PERIOD)).me.points).toBe(0);

    const january = await service.view(USERS.top, {
      scope: 'GLOBAL',
      period: 'MONTH',
      periodKey: '2024-01',
    });
    expect(january.me.points).toBe(500);
  });

  it('admin ro‘yxati o‘z davrini oladi', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.top, 300);
    await minutes(USERS.top, 30);

    // Joriy oy — sinov ma'lumotlari u yerda yo'q.
    const current = await service.adminCurrent('MONTH', { page: 1, limit: 20, skip: 0 });

    expect(current.items.map((item) => item.userId)).not.toContain(USERS.top);
  });

  it('o‘chirilgan tur bo‘sh ro‘yxat qaytaradi, lekin ochko ko‘rinadi', async () => {
    if (skipIfNoDb()) return;

    await award(USERS.top, 100);
    await minutes(USERS.top, 30);
    settings.getLeaderboards.mockImplementation(async () =>
      parseLeaderboardRules({
        types: [{ scope: 'GLOBAL', period: 'MONTH', isEnabled: false }],
      }),
    );

    const view = await service.view(USERS.top, PERIOD);

    expect(view.items).toHaveLength(0);
    expect(view.prizeBanner).toBeNull();
    expect(view.me.points).toBe(100);
  });

  it('admin ro‘yxatida ism, telefon va signallar bo‘ladi', async () => {
    if (skipIfNoDb()) return;

    const today = toDayKey(new Date());
    await award(USERS.top, 300, { dayKey: today });
    await minutes(USERS.top, 30, today);

    const result = await service.adminCurrent('MONTH', { page: 1, limit: 100, skip: 0 });
    const mine = result.items.find((item) => item.userId === USERS.top);

    expect(mine).toMatchObject({
      fullName: 'Dilnoza Karimova',
      points: 300,
      minutes: 30,
      visibility: 'PUBLIC',
    });
    expect(mine?.phone).toMatch(/^\+998/);
  });
});
