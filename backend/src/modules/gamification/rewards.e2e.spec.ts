import { DataSource } from 'typeorm';
import { REGIONS_DEFAULT } from '@modules/settings/defaults/regions.defaults';
import { config as loadEnv } from 'dotenv';
import { GamificationSettingsService } from './gamification-settings.service';
import { GamificationStateService } from './gamification-state.service';
import { parseGiftBoxRules } from './gift-box-rules';
import { parseRewardRules } from './reward-rules';
import { RewardsService } from './rewards.service';
import { UserGift } from './user-gift.entity';
import { UserReward } from './user-reward.entity';

loadEnv();

/**
 * `GET /me/rewards` ning **haqiqiy bazadagi** xulqi.
 *
 * Nega mock yetmaydi: ko'rinish berilgan sovg'alar va ochilmagan
 * qutilar qatorlaridan yig'iladi — `jsonb` `payload` ning
 * o'qilishi, muddat solishtirish va soft-delete filtri mock'da
 * shunchaki qaytarilgan massiv bo'lib qolardi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USER = '00000000-0000-4000-8000-00000000c1a6';
const OTHER = '00000000-0000-4000-8000-00000000c1a7';
const PHONES = ['+998000000007', '+998000000008'];

const CATALOG = {
  catalog: [
    {
      code: 'FREEZE_1',
      type: 'STREAK_FREEZE',
      title: { uz: 'Seriya muzlatgich × 1' },
      params: { count: 1 },
    },
    {
      code: 'GOLD_TRIAL_3D',
      type: 'SUBSCRIPTION_TRIAL',
      title: { uz: '3 kunlik Gold sinovi' },
      params: { tier: 'GOLD', days: 3 },
    },
  ],
  road: [
    { atAcorns: 300, rewardCode: 'FREEZE_1', title: { uz: 'Muzlatgich' }, sortOrder: 1 },
    { atAcorns: 1500, rewardCode: 'GOLD_TRIAL_3D', title: { uz: 'Sinov' }, sortOrder: 2 },
  ],
  streak: [
    {
      streakDays: 7,
      rewardCode: null,
      giftBoxCode: 'STREAK_7_BOX',
      title: { uz: '7 kun' },
      repeatable: true,
      sortOrder: 1,
    },
  ],
  rules: [{ uz: "Yong'oq sarflanmaydi." }],
};

const BOXES = [
  {
    code: 'STREAK_7_BOX',
    title: { uz: "7 kunlik seriya sovg'asi" },
    eyebrow: { uz: '7 KUNLIK SERIYA' },
    trigger: 'STREAK_DAYS',
    triggerValue: 7,
    contents: [{ rewardCode: 'FREEZE_1', weight: 100 }],
  },
];

/** `regions` sozlamasi — standart ro'yxat bilan. */
const regionsStub = {
  findSelectable: async (code: string) =>
    REGIONS_DEFAULT.find((region) => region.code === code && region.isActive) ?? null,
};

describe('RewardsService (baza bilan)', () => {
  let dataSource: DataSource;
  let service: RewardsService;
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
      console.error('Bazaga ulanib bo‘lmadi — sovg‘a testlari o‘tkazib yuborildi:', error);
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

    // Katalog qat'iy: uning tahlili `reward-rules.spec.ts` da.
    const settings = {
      getRewards: async () => parseRewardRules(CATALOG),
      getGiftBoxes: async () => parseGiftBoxRules(BOXES).boxes,
      getGoal: async () => ({ reminderDefaultEnabled: true, reminderDefaultTime: '21:00' }),
    } as unknown as GamificationSettingsService;

    // Berish alohida sinaladi (`reward-grant.e2e.spec.ts`);
    // bu yerda sinov mavzusi — ko'rinish.
    service = new RewardsService(
      settings,
      new GamificationStateService(settings, dataSource),
      dataSource.getRepository(UserReward),
      dataSource.getRepository(UserGift),
      {} as never,
      dataSource,
      regionsStub as never,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [[USER, OTHER]]);
    await dataSource.destroy();
  });

  const cleanup = async () => {
    await dataSource.query('DELETE FROM user_rewards WHERE user_id = ANY($1)', [[USER, OTHER]]);
    await dataSource.query('DELETE FROM user_gifts WHERE user_id = ANY($1)', [[USER, OTHER]]);
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = ANY($1)', [
      [USER, OTHER],
    ]);
  };

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
  });

  const skipIfNoDb = () => {
    if (!available) {
      console.warn('ALLOW_DB_SPEC=1 berilmagan — sovg‘a testlari o‘tkazib yuborildi.');
    }
    return !available;
  };

  const seedState = (acorns: number, current = 0, best = 0) =>
    dataSource.query(
      `INSERT INTO user_gamification (user_id, acorns_total, streak_current, streak_best)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO UPDATE
         SET acorns_total = $2, streak_current = $3, streak_best = $4`,
      [USER, acorns, current, best],
    );

  const grant = (
    user: string,
    code: string,
    over: { status?: string; activateBefore?: string | null; payload?: unknown } = {},
  ) =>
    dataSource.query(
      `INSERT INTO user_rewards
         (user_id, reward_code, type, status, source, idempotency_key, count,
          activate_before, payload)
       VALUES ($1, $2, 'STREAK_FREEZE', $3, 'ROAD', $4, 1, $5::timestamptz, $6::jsonb)`,
      [
        user,
        code,
        over.status ?? 'CLAIMED',
        `ROAD:${user}:road-${code === 'FREEZE_1' ? 300 : 1500}`,
        over.activateBefore ?? null,
        JSON.stringify(over.payload ?? { title: { uz: 'Berilgan nom' } }),
      ],
    );

  const gift = (user: string, key: string, openedAt: string | null = null) =>
    dataSource.query(
      `INSERT INTO user_gifts (user_id, box_code, source, idempotency_key, opened_at)
       VALUES ($1, 'STREAK_7_BOX', 'STREAK', $2, $3::timestamptz)`,
      [user, key, openedAt],
    );

  it('yo‘l holatlari yong‘oq bo‘yicha hisoblanadi', async () => {
    if (skipIfNoDb()) return;

    await seedState(1240);
    const view = await service.view(USER);

    expect(view.acornsTotal).toBe(1240);
    expect(view.road.map((step) => step.status)).toEqual(['READY', 'NEXT']);
    expect(view.next).toMatchObject({ atAcorns: 1500, remaining: 260 });
  });

  it('berilgan qadam CLAIMED bo‘ladi', async () => {
    if (skipIfNoDb()) return;

    await seedState(1240);
    await grant(USER, 'FREEZE_1');

    const view = await service.view(USER);
    expect(view.road[0].status).toBe('CLAIMED');
  });

  it('inventar sarlavhasi berilgan paytdagi nusxadan olinadi', async () => {
    if (skipIfNoDb()) return;

    // Ta'rif keyin o'zgarsa ham foydalanuvchi **o'zi olgan**
    // narsani ko'rishi kerak.
    await seedState(300);
    await grant(USER, 'FREEZE_1', { payload: { title: { uz: 'Eski nom' } } });

    const view = await service.view(USER);
    expect(view.inventory[0].title).toEqual({ uz: 'Eski nom' });
  });

  it('nusxasi yo‘q bo‘lsa kod sarlavha o‘rnida turadi', async () => {
    if (skipIfNoDb()) return;

    await seedState(300);
    await grant(USER, 'FREEZE_1', { payload: {} });

    expect((await service.view(USER)).inventory[0].title).toEqual({ uz: 'FREEZE_1' });
  });

  it('muddati o‘tgan element EXPIRED bo‘lib ko‘rinadi, bazada READY qoladi', async () => {
    if (skipIfNoDb()) return;

    await seedState(300);
    await grant(USER, 'FREEZE_1', {
      status: 'READY',
      activateBefore: new Date(Date.now() - 86_400_000).toISOString(),
    });

    expect((await service.view(USER)).inventory[0].status).toBe('EXPIRED');
    // O'qish so'rovi holat o'zgartirmasligi kerak.
    const [row] = await dataSource.query(`SELECT status FROM user_rewards WHERE user_id = $1`, [
      USER,
    ]);
    expect(row.status).toBe('READY');
  });

  it('muddati yetmagan element READY qoladi', async () => {
    if (skipIfNoDb()) return;

    await seedState(300);
    await grant(USER, 'FREEZE_1', {
      status: 'READY',
      activateBefore: new Date(Date.now() + 86_400_000).toISOString(),
    });

    expect((await service.view(USER)).inventory[0].status).toBe('READY');
  });

  it('ochilmagan quti ro‘yxatga tushadi, ochilgani yo‘q', async () => {
    if (skipIfNoDb()) return;

    await seedState(300, 7, 7);
    await gift(USER, `STREAK:${USER}:streak-7-1`);
    await gift(USER, `STREAK:${USER}:streak-7-2`, new Date().toISOString());

    const view = await service.view(USER);
    expect(view.readyGifts).toHaveLength(1);
  });

  it('seriya qutisi berilgan bo‘lsa qadam CLAIMED', async () => {
    if (skipIfNoDb()) return;

    // Quti — sovg'aning o'zi, alohida inventar yozuvi yo'q.
    await seedState(300, 7, 7);
    await gift(USER, `STREAK:${USER}:streak-7-1`);

    expect((await service.view(USER)).streakRewards[0].status).toBe('CLAIMED');
  });

  it('seriya uzilgan bo‘lsa sovg‘a qayta qulflanadi', async () => {
    if (skipIfNoDb()) return;

    // Berish `current` ga tayanadi, shuning uchun ko'rinish ham
    // shunga tayanishi kerak — aks holda "Tayyor!" ko'rsatilar,
    // sovg'a esa hech qachon kelmasdi.
    await seedState(300, 0, 7);
    expect((await service.view(USER)).streakRewards[0]).toMatchObject({
      status: 'LOCKED',
      current: 0,
    });
  });

  it('takrorlanadigan quti keyingi tsiklda yana READY', async () => {
    if (skipIfNoDb()) return;

    await seedState(300, 14, 14);
    await gift(USER, `STREAK:${USER}:streak-7-1`);
    expect((await service.view(USER)).streakRewards[0].status).toBe('READY');
  });

  it('quti sarlavhasi va eyebrow ta’rifdan olinadi', async () => {
    if (skipIfNoDb()) return;

    await seedState(300, 7, 7);
    await gift(USER, `STREAK:${USER}:streak-7-1`);

    const [ready] = (await service.view(USER)).readyGifts;
    expect(ready.title).toEqual({ uz: "7 kunlik seriya sovg'asi" });
    expect(ready.eyebrow).toEqual({ uz: '7 KUNLIK SERIYA' });
  });

  it('boshqa foydalanuvchining sovg‘asi va qutisi ko‘rinmaydi', async () => {
    if (skipIfNoDb()) return;

    await seedState(300);
    await grant(OTHER, 'FREEZE_1');
    await gift(OTHER, `STREAK:${OTHER}:streak-7-1`);

    const view = await service.view(USER);
    expect(view.inventory).toEqual([]);
    expect(view.readyGifts).toEqual([]);
    expect(view.road[0].status).toBe('READY');
  });

  it('javobda ichki maydonlar chiqmaydi', async () => {
    if (skipIfNoDb()) return;

    await seedState(300);
    await grant(USER, 'FREEZE_1');
    await gift(USER, `STREAK:${USER}:streak-7-1`);

    const view = await service.view(USER);
    // Serializatsiya qatlami yo'q — qaytgan narsa to'g'ridan-to'g'ri
    // mijozga boradi.
    const serialized = JSON.stringify(view);
    expect(serialized).not.toContain('idempotencyKey');
    expect(serialized).not.toContain('idempotency_key');
    expect(serialized).not.toContain(USER);
    expect(Object.keys(view.inventory[0]).sort()).toEqual([
      'count',
      'id',
      'status',
      'title',
      'type',
    ]);
  });

  it('o‘chirilgan sovg‘a ro‘yxatga kirmaydi', async () => {
    if (skipIfNoDb()) return;

    await seedState(300);
    await grant(USER, 'FREEZE_1');
    await dataSource.query(`UPDATE user_rewards SET deleted_at = now() WHERE user_id = $1`, [USER]);

    expect((await service.view(USER)).inventory).toEqual([]);
  });
});
