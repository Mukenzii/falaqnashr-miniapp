import { AdminService } from './admin.service';
import { StatsInterval, StatsMetric } from './dto/stats-query.dto';

/** Zanjirlanadigan query builder mock (kerakli natijani qaytaradi). */
function qb(raw: unknown[] = []) {
  const m: Record<string, jest.Mock> = {};
  const chain = [
    'select',
    'addSelect',
    'where',
    'andWhere',
    'innerJoin',
    'leftJoin',
    'groupBy',
    'addGroupBy',
    'orderBy',
    'limit',
    'setParameter',
    'take',
    'skip',
  ];
  for (const k of chain) m[k] = jest.fn(() => m);
  m.getRawMany = jest.fn().mockResolvedValue(raw);
  m.getRawOne = jest.fn().mockResolvedValue(undefined);
  m.getCount = jest.fn().mockResolvedValue(0);
  return m;
}

function repoMock(raw: unknown[] = []): any {
  return {
    createQueryBuilder: jest.fn(() => qb(raw)),
    count: jest.fn().mockResolvedValue(0),
  };
}

function build(over: Record<string, any> = {}) {
  const repos = {
    user: repoMock(),
    book: repoMock(),
    edition: repoMock(),
    purchase: repoMock(),
    sub: repoMock(),
    review: repoMock(),
    progress: repoMock(),
    device: repoMock(),
    asset: repoMock(),
    ...over,
  };
  const subscriptions = { grantSubscription: jest.fn() } as any;
  return new AdminService(
    repos.user,
    repos.book,
    repos.edition,
    repos.purchase,
    repos.sub,
    repos.review,
    repos.progress,
    repos.device,
    repos.asset,
    subscriptions,
  );
}

describe('AdminService.timeseries', () => {
  it("bo'sh ma'lumotda bo'sh massiv qaytaradi", async () => {
    const service = build();
    const out = await service.timeseries({
      metric: StatsMetric.REVENUE,
      interval: StatsInterval.DAY,
    });
    expect(out).toEqual([]);
  });

  it('revenue qatorlarini { date, count, amount } ga map qiladi', async () => {
    const purchase = repoMock([{ date: '2026-06-01T00:00:00.000Z', count: '3', amount: '90000' }]);
    const service = build({ purchase });
    const out = await service.timeseries({
      metric: StatsMetric.REVENUE,
      interval: StatsInterval.DAY,
    });
    expect(out).toEqual([{ date: '2026-06-01', count: 3, amount: 90000 }]);
  });
});

describe('AdminService.breakdown', () => {
  it("barcha enum kalitlarini 0 bilan to'ldiradi", async () => {
    const out = await build().breakdown();
    expect(out.booksByStatus).toEqual({ DRAFT: 0, PROCESSING: 0, PUBLISHED: 0 });
    expect(out.booksByAccessType).toEqual({
      FREE: 0,
      SUBSCRIPTION: 0,
      PURCHASE: 0,
    });
    expect(out.editionsByFormat).toEqual({ AUDIO: 0, EBOOK: 0 });
    expect(out.devicesByPlatform).toEqual({ ANDROID: 0, IOS: 0, TELEGRAM: 0 });
    expect(out.ratingDistribution).toEqual({
      '1': 0,
      '2': 0,
      '3': 0,
      '4': 0,
      '5': 0,
    });
    expect(out.subscriptionsByPlan).toEqual([]);
  });
});
