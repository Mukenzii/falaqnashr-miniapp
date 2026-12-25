import { AcornLedger } from '@modules/gamification/acorn-ledger.entity';
import { Repository } from 'typeorm';
import { LeaderboardService, QueryRow } from './leaderboard.service';
import {
  DEFAULT_LEADERBOARD_RULES,
  LeaderboardRules,
  LeaderboardType,
  typeKey,
} from './leaderboard-settings';

/**
 * `currentRanks` — admin kartasidagi `leaderboardRanks` (`moderation.md`
 * §2.1). Baza so'rovi (`rows`) mock qilinadi: tekshirilayotgan narsa —
 * qaysi turlar so'raladi va o'rin qanday chiqadi.
 */
describe('LeaderboardService.currentRanks', () => {
  const ME = '11111111-1111-1111-1111-111111111111';
  const RIVAL = '22222222-2222-2222-2222-222222222222';

  const row = (userId: string, points: number, minutes = 100): QueryRow => ({
    user_id: userId,
    points,
    points_before: 0,
    reached_at: '2026-11-10T10:00:00Z',
    reached_before: null,
    books: '1',
    minutes,
    minutes_before: 0,
    minutes_yesterday: 0,
    full_name: 'Test',
    avatar_url: null,
    region_code: null,
    phone: null,
    visibility: null,
    streak: null,
    banned_global: null,
    banned_friends: null,
  });

  const typesOf = (
    enabled: { scope: 'GLOBAL' | 'FRIENDS'; period: 'WEEK' | 'MONTH' | 'YEAR' }[],
  ) => {
    const types = new Map<string, LeaderboardType>();
    for (const [key, type] of DEFAULT_LEADERBOARD_RULES.types) {
      const on = enabled.some((item) => typeKey(item.scope, item.period) === key);
      types.set(key, { ...type, isEnabled: on, minMinutesToAppear: 0 });
    }
    return types;
  };

  const serviceWith = (
    rows: QueryRow[],
    enabled: { scope: 'GLOBAL' | 'FRIENDS'; period: 'WEEK' | 'MONTH' | 'YEAR' }[],
  ) => {
    const query = jest.fn(async () => rows);
    const rules: LeaderboardRules = { ...DEFAULT_LEADERBOARD_RULES, types: typesOf(enabled) };
    const service = new LeaderboardService(
      { query } as unknown as Repository<AcornLedger>,
      { query: jest.fn(async () => []) } as never,
      { getLeaderboards: jest.fn(async () => rules) } as never,
      {} as never,
      {} as never,
    );
    return { service, query };
  };

  it("faqat yoqilgan turlarni so'raydi", async () => {
    const { service, query } = serviceWith(
      [row(ME, 320)],
      [
        { scope: 'GLOBAL', period: 'WEEK' },
        { scope: 'FRIENDS', period: 'WEEK' },
      ],
    );

    const ranks = await service.currentRanks(ME);

    expect(ranks).toHaveLength(2);
    expect(query).toHaveBeenCalledTimes(2);
    expect(ranks.map((item) => `${item.scope}:${item.period}`).sort()).toEqual([
      'FRIENDS:WEEK',
      'GLOBAL:WEEK',
    ]);
  });

  it("o'rin va ochkoni beradi", async () => {
    const { service } = serviceWith(
      [row(RIVAL, 500), row(ME, 320)],
      [{ scope: 'GLOBAL', period: 'WEEK' }],
    );

    const [rank] = await service.currentRanks(ME);

    expect(rank.rank).toBe(2);
    expect(rank.points).toBe(320);
    expect(rank.periodKey).toMatch(/^\d{4}-W\d{2}$/);
  });

  it("ro'yxatga kirmagan odamda `rank: null`, ochko esa qoladi", async () => {
    const banned = { ...row(ME, 320), banned_global: true };
    const { service } = serviceWith(
      [banned, row(RIVAL, 500)],
      [{ scope: 'GLOBAL', period: 'WEEK' }],
    );

    const [rank] = await service.currentRanks(ME);

    expect(rank.rank).toBeNull();
    expect(rank.points).toBe(320);
  });

  it('davrda hech narsa qilmagan odamda nol', async () => {
    const { service } = serviceWith([row(RIVAL, 500)], [{ scope: 'GLOBAL', period: 'MONTH' }]);

    const [rank] = await service.currentRanks(ME);

    expect(rank.rank).toBeNull();
    expect(rank.points).toBe(0);
    expect(rank.period).toBe('MONTH');
  });

  it("hamma tur o'chirilgan bo'lsa bo'sh massiv", async () => {
    const { service, query } = serviceWith([row(ME, 320)], []);

    expect(await service.currentRanks(ME)).toEqual([]);
    expect(query).not.toHaveBeenCalled();
  });
});
