import { PRIZES_DEFAULT } from '@modules/settings/defaults/prizes.defaults';
import { parseLeaderboardRules } from './leaderboard-settings';
import { parsePrizeRules } from './prize-settings';
import { PrizesService } from './prizes.service';

describe('PrizesService', () => {
  let settings: any;
  let service: PrizesService;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-16T07:00:00Z'));
    settings = {
      getPrizes: jest.fn(async () => parsePrizeRules(PRIZES_DEFAULT)),
      getLeaderboards: jest.fn(async () => parseLeaderboardRules(undefined)),
    };
    service = new PrizesService(settings);
  });

  afterEach(() => jest.useRealTimers());

  it('oylik jadval joriy davr uchun render qilinadi', async () => {
    const view = await service.view('MONTH');

    expect(view).toMatchObject({ scope: 'global', period: 'month', periodKey: '2026-10' });
    expect(view!.title.uz).toBe('Oylik musobaqa · Oktabr');
    expect(view!.tiers[0]).toMatchObject({ rankFrom: 1, rankTo: 1, kind: 'GOLD' });
  });

  it('yillik jadvalda `{year}` to‘ldiriladi va `topN` saqlanadi', async () => {
    const view = await service.view('YEAR');

    expect(view!.title.uz).toBe('Yillik · «Yil kitobxoni 2026»');
    expect(view!.tiers.at(-1)).toMatchObject({ topN: 100, rankFrom: null, rankTo: null });
    expect(view!.tiers.at(-1)!.title.uz).toBe('Maxsus «Alloma 2026» nishoni va ramka');
  });

  it("`scope` berilmasa hafta — do'stlar jadvali", async () => {
    const view = await service.view('WEEK');

    expect(view).toMatchObject({ scope: 'friends', period: 'week' });
  });

  it('qoidalar va izoh `leaderboards` dan keladi', async () => {
    const view = await service.view('MONTH');

    expect(view!.rules.length).toBeGreaterThan(0);
    expect(view!.disclaimer?.uz).toContain('namuna');
  });

  it("jadval yo'q bo'lsa null", async () => {
    expect(await service.view('WEEK', 'GLOBAL')).toBeNull();
  });

  it("o'chiq jadval ham null", async () => {
    settings.getPrizes.mockImplementation(async () =>
      parsePrizeRules({
        tables: [
          {
            scope: 'GLOBAL',
            period: 'MONTH',
            isEnabled: false,
            title: { uz: 'A' },
            tiers: [
              {
                rankFrom: 1,
                rankTo: 1,
                kind: 'GOLD',
                title: { uz: 'X' },
                rewards: [{ type: 'ACORN_BONUS', amount: 10 }],
              },
            ],
          },
        ],
      }),
    );

    expect(await service.view('MONTH')).toBeNull();
    expect(await service.hasTable('GLOBAL', 'MONTH')).toBe(false);
  });

  it('`hasTable` yoqilgan jadvalni topadi', async () => {
    expect(await service.hasTable('GLOBAL', 'MONTH')).toBe(true);
    expect(await service.hasTable('GLOBAL', 'WEEK')).toBe(false);
  });

  it("javobda ichki `rewards` bo'lmaydi", async () => {
    const view = await service.view('MONTH');

    expect(JSON.stringify(view)).not.toContain('badgeCode');
    expect(JSON.stringify(view)).not.toContain('SUBSCRIPTION_GRANT');
  });
});
