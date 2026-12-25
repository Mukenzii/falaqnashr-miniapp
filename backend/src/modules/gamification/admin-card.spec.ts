import { AdminGamificationService } from './admin-gamification.service';
import { BadgeRule } from './badge-rules';
import { DEFAULT_GOAL_RULES } from './goal-settings';
import { DEFAULT_LEVELS } from './level-rules';
import { DEFAULT_STREAK_RULES } from './streak-settings';
import { RewardStatus } from './user-reward.entity';
import { SessionReviewStatus } from './session-review.enum';

/**
 * Admin kartasidagi 2026-11-17 da qo'shilgan maydonlar
 * (`moderation.md` §2.1): `leaderboardRanks`, `antiCheat`,
 * `badges[].source`, `badges[].isHidden`, `totals.friendsCount`,
 * `totals.rewardsReady`.
 */
describe('AdminGamificationService.card — panel kutgan maydonlar', () => {
  const USER = '11111111-1111-1111-1111-111111111111';

  const badge = (code: string, isHidden = false): BadgeRule => ({
    code,
    name: { uz: code },
    description: { uz: '' },
    icon: null,
    iconUrl: null,
    style: 'FILLED' as BadgeRule['style'],
    awardType: 'AUTO' as BadgeRule['awardType'],
    conditionType: 'BOOKS_FINISHED' as BadgeRule['conditionType'],
    conditionParams: {},
    target: 1,
    rewardAcorns: 0,
    showProgressWhenLocked: true,
    isHidden,
    isActive: true,
    sortOrder: 1,
  });

  const build = (options: {
    owned?: { code: string; unlockedAt: Date | null; source: 'RULE' | 'ADMIN' | 'PRIZE' }[];
    rewards?: { status: RewardStatus; activateBefore: Date | null }[];
    friends?: number;
    sessions?: Partial<Record<SessionReviewStatus, number>>;
    ranks?: unknown[];
    ranksFail?: boolean;
  }) => {
    const sessionCounts = options.sessions ?? {};
    return new AdminGamificationService(
      {
        getAll: jest.fn(async () => ({
          badges: [badge('FIRST_STEP'), badge('SECRET', true)],
          levels: DEFAULT_LEVELS,
          streak: DEFAULT_STREAK_RULES,
          goal: DEFAULT_GOAL_RULES,
        })),
      } as never,
      {
        ensure: jest.fn(async () => ({
          acornsTotal: 320,
          streakCurrent: 3,
          streakBest: 7,
          freezesAvailable: 1,
          streakLastDayKey: '2026-11-17',
          goalMinutes: 20,
          levelCode: null,
          leaderboardBannedAt: null,
          watchedAt: null,
        })),
        goalView: jest.fn(() => ({ minutes: 20 })),
      } as never,
      {
        lifetime: jest.fn(async () => ({ activeSeconds: 600, firstDayKey: '2026-11-01' })),
        booksFinished: jest.fn(async () => 2),
      } as never,
      { measure: jest.fn(async () => new Map()) } as never,
      { counts: jest.fn(async () => ({ unlocked: 1, total: 1 })) } as never,
      {} as never,
      { query: jest.fn(async () => [{ total: 0 }]) } as never,
      {
        findOne: jest.fn(async () => ({ id: USER, fullName: 'Test', phone: null, email: null })),
      } as never,
      { find: jest.fn(async () => options.owned ?? []) } as never,
      {
        query: jest.fn(async () => [
          {
            open_cases: sessionCounts[SessionReviewStatus.OPEN] ?? 0,
            confirmed_cases: sessionCounts[SessionReviewStatus.CONFIRMED] ?? 0,
          },
        ]),
      } as never,
      { find: jest.fn(async () => options.rewards ?? []) } as never,
      { query: jest.fn(async () => [{ total: String(options.friends ?? 0) }]) } as never,
      {
        currentRanks: jest.fn(async () => {
          if (options.ranksFail) {
            throw new Error('statement timeout');
          }
          return options.ranks ?? [];
        }),
      } as never,
      {} as never,
      {} as never,
      {} as never,
    );
  };

  it('nishon manbasi va yashirinligi qaytadi', async () => {
    const service = build({
      owned: [{ code: 'FIRST_STEP', unlockedAt: new Date('2026-11-02'), source: 'ADMIN' }],
    });

    const card = (await service.card(USER)) as {
      badges: { code: string; source: string | null; isHidden: boolean }[];
    };

    expect(card.badges).toEqual([
      expect.objectContaining({ code: 'FIRST_STEP', source: 'ADMIN', isHidden: false }),
      // Yopiq nishonda manba yo'q.
      expect.objectContaining({ code: 'SECRET', source: null, isHidden: true }),
    ]);
  });

  it("do'stlar soni va kutayotgan sovg'alar sanaladi", async () => {
    const service = build({
      friends: 4,
      rewards: [
        { status: RewardStatus.READY, activateBefore: null },
        { status: RewardStatus.READY, activateBefore: new Date('2027-01-01') },
      ],
    });

    const card = (await service.card(USER)) as {
      totals: { friendsCount: number; rewardsReady: number };
    };

    expect(card.totals.friendsCount).toBe(4);
    expect(card.totals.rewardsReady).toBe(2);
  });

  it("muddati o'tgan `READY` sovg'a sanalmaydi", async () => {
    const service = build({
      rewards: [
        { status: RewardStatus.READY, activateBefore: new Date('2020-01-01') },
        { status: RewardStatus.READY, activateBefore: null },
      ],
    });

    const card = (await service.card(USER)) as { totals: { rewardsReady: number } };

    expect(card.totals.rewardsReady).toBe(1);
  });

  it("anti-cheat ishlari holati bo'yicha sanaladi", async () => {
    const service = build({
      sessions: { [SessionReviewStatus.OPEN]: 3, [SessionReviewStatus.CONFIRMED]: 1 },
    });

    const card = (await service.card(USER)) as {
      antiCheat: { openCases: number; confirmedCases: number };
    };

    // `DISMISSED` hisobga kirmaydi.
    expect(card.antiCheat).toEqual({ openCases: 3, confirmedCases: 1 });
  });

  it("reyting o'rinlari kartaga o'tadi", async () => {
    const ranks = [
      { scope: 'GLOBAL', period: 'WEEK', periodKey: '2026-W47', rank: 12, points: 320 },
    ];
    const service = build({ ranks });

    const card = (await service.card(USER)) as { leaderboardRanks: unknown[] };

    expect(card.leaderboardRanks).toEqual(ranks);
  });

  it('reyting hisobi yiqilsa karta baribir ochiladi', async () => {
    const service = build({ ranksFail: true, friends: 2 });

    const card = (await service.card(USER)) as {
      leaderboardRanks: unknown[];
      totals: { friendsCount: number };
    };

    // Butun moderatsiya kartasi (ledger, kuzatuv, chetlatish)
    // reyting yig'masi tufayli `500` bo'lib ketmasligi kerak.
    expect(card.leaderboardRanks).toEqual([]);
    expect(card.totals.friendsCount).toBe(2);
  });
});
