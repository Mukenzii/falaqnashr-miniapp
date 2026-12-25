import { BadRequestException } from '@nestjs/common';
import { AdminAnalyticsService } from './admin-analytics.service';
import { ActivityTracker } from '@modules/analytics/activity-tracker.service';

/** Mahsulot hisobotlari (B14–B17). SQL jonli bazada tekshirilgan — bu yerda xaritalash va davr. */
describe('AdminAnalyticsService', () => {
  const build = (responses: unknown[][]) => {
    const query = jest.fn();
    responses.forEach((rows) => query.mockResolvedValueOnce(rows));
    return { service: new AdminAnalyticsService({ query } as never), query };
  };

  it('B14: DAU/WAU/MAU va yopishqoqlik kechagi to‘liq kundan', async () => {
    const { service } = build([
      [{ as_of: '2026-12-12', dau: 189, dau_yesterday: 396, wau: 1410, mau: 4254 }],
      [{ dau: 22, wau: 55, mau: 146 }],
      [{ date: '2026-12-12', active: 189, readers: 22 }],
    ]);

    const report = await service.activeUsers({});

    expect(report).toMatchObject({
      dau: 189,
      dauYesterday: 396,
      wau: 1410,
      mau: 4254,
      stickiness: 0.0931,
      readers: { dau: 22, wau: 55, mau: 146 },
    });
  });

  it('B15: voronka bosqichlari va ro‘yxatga nisbatan ulush', async () => {
    const { service } = build([[{ signup: 200, first_book: 50, trial: 10, paid: 5 }]]);

    const report = await service.funnel({ from: '2026-11-01', to: '2026-11-30' });

    expect(report.steps).toEqual([
      { key: 'SIGNUP', count: 200, rate: 1 },
      { key: 'FIRST_BOOK', count: 50, rate: 0.25 },
      { key: 'TRIAL', count: 10, rate: 0.05 },
      { key: 'PAID', count: 5, rate: 0.025 },
    ]);
  });

  it('B16: retention maxraji — N-kuni o‘tgan a‘zolar; hali hech kim yetmagan — null', async () => {
    const { service, query } = build([
      [{ cohort: '2026-12-01', size: 100, e1: 90, r1: 18, e7: 40, r7: 4, e30: 0, r30: 0 }],
    ]);

    const [row] = await service.retention({ interval: 'month' });

    expect(row.d1).toEqual({ eligible: 90, retained: 18, rate: 0.2 });
    expect(row.d7.rate).toBe(0.1);
    expect(row.d30.rate).toBeNull();
    expect(query.mock.calls[0][1][3]).toBe('month');
  });

  it('B17: churn ulushi kutilayotganlarsiz', async () => {
    const { service } = build([
      [{ month: '2026-12', ending: 70, renewed: 2, pending: 39, churned: 29 }],
    ]);

    const [row] = await service.churn({});

    expect(row.churnRate).toBe(0.9355);
  });

  it.each([
    [{ from: '2026-12-10', to: '2026-12-01' }],
    [{ from: '2025-01-01', to: '2026-12-01' }],
    [{ from: '2026-02-01', to: '2026-02-31' }],
  ])('noto‘g‘ri yoki juda uzun davr — 400 (%o)', async (range) => {
    const { service, query } = build([]);
    await expect(service.funnel(range)).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('churn: davr oy boshidan, retention: hafta dushanbasidan', async () => {
    const { service, query } = build([[], []]);

    await service.churn({ from: '2026-06-16', to: '2026-12-12' });
    await service.retention({ from: '2026-12-10', to: '2026-12-12' }); // payshanba

    expect(query.mock.calls[0][1][0]).toBe('2026-06-01');
    expect(query.mock.calls[1][1][0]).toBe('2026-12-07');
  });

  it('kuzatuvchi xatoni yutadi — login yiqilmaydi', async () => {
    const tracker = new ActivityTracker({
      query: jest.fn().mockRejectedValue(new Error('db yo‘q')),
    } as never);
    await expect(tracker.touch('u1')).resolves.toBeUndefined();
  });
});
