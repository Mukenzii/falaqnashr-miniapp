import { AdminService } from './admin.service';
import { StatsInterval, StatsMetric } from './dto/stats-query.dto';
import { SalesFilterSource, SalesFilterType } from './dto/admin-sales-filter.dto';
import { SubscriptionSource } from '@modules/subscriptions/subscription-source.enum';

/**
 * Tushum hisobi: **faqat to'langan** obunalar (`source = PAYMENT`).
 *
 * Admin qo'lda bergan obuna (`REWARD`) prodda tushumga qo'shilib ketgan edi
 * (grafik va "Sotuvlar" ro'yxatida), shuning uchun bu shartlar test bilan
 * qotirilgan: SQL matni o'zgarsa test yiqiladi.
 */

/** Chaqiruvlarni yozib boradigan query builder mock. */
function qb(raw: unknown[], log: string[]) {
  const m: Record<string, jest.Mock> = {};
  const recorded = ['select', 'addSelect', 'where', 'andWhere', 'innerJoin', 'leftJoin'];
  for (const k of recorded) {
    m[k] = jest.fn((sql: unknown) => {
      log.push(`${k}:${String(sql)}`);
      return m;
    });
  }
  for (const k of [
    'groupBy',
    'addGroupBy',
    'orderBy',
    'limit',
    'setParameter',
    'take',
    'skip',
    'withDeleted',
  ]) {
    m[k] = jest.fn(() => m);
  }
  m.getRawMany = jest.fn().mockResolvedValue(raw);
  m.getRawOne = jest.fn().mockResolvedValue({ count: '0', revenue: '0' });
  m.getCount = jest.fn().mockResolvedValue(0);
  return m;
}

function repoMock(raw: unknown[], log: string[]): any {
  return {
    createQueryBuilder: jest.fn(() => qb(raw, log)),
    // Sovg'a tushumi (B13) — bo'sh: bu testlar obuna qatorlari haqida.
    manager: { createQueryBuilder: jest.fn(() => qb([], [])) },
    count: jest.fn().mockResolvedValue(0),
    findAndCount: jest.fn().mockResolvedValue([[], 0]),
  };
}

function build(subRaw: unknown[] = []) {
  const subLog: string[] = [];
  const sub = repoMock(subRaw, subLog);
  const other = () => repoMock([], []);
  const service = new AdminService(
    other(),
    other(),
    other(),
    other(),
    sub,
    other(),
    other(),
    other(),
    other(),
    { grantSubscription: jest.fn() } as any,
  );
  return { service, sub, subLog };
}

describe('Obuna tushumi', () => {
  it("grafikda summa faqat to'langan qatorlardan olinadi", async () => {
    const { service, subLog } = build([
      { date: '2026-06-01T00:00:00.000Z', count: '5', amount: '58000' },
    ]);

    const out = await service.timeseries({
      metric: StatsMetric.SUBSCRIPTIONS,
      interval: StatsInterval.DAY,
    });

    expect(out).toEqual([{ date: '2026-06-01', count: 5, amount: 58000 }]);
    const amountSelect = subLog.find((line) => line.includes('SUM('))!;
    expect(amountSelect).toContain('s.source = :paidSource');
    expect(amountSelect).toContain('s.amount');
    // Joriy tarif narxi ishlatilmaydi: o'tgan oylarning tushumi tarif
    // tahrirlanganda qayta yozilib ketmasligi kerak.
    expect(subLog.join('\n')).not.toContain('plan.price');
    expect(subLog.join('\n')).not.toContain('innerJoin:s.plan');
    // Sana `createdAt` bo'yicha: `startsAt` faol obuna ustiga olinganda
    // kelgusi oyga suriladi va pul boshqa katakka tushib ketardi.
    expect(subLog.join('\n')).toContain('s.createdAt');
    expect(subLog.join('\n')).not.toContain('s.startsAt BETWEEN');
  });

  it('umumiy tushumda `txnId` emas, `source` sharti ishlatiladi', async () => {
    const { service, subLog } = build();

    await service.stats();

    const text = subLog.join('\n');
    // `NULL != 'admin_grant'` → NULL: `txnId` yozilmagan haqiqiy to'lov
    // qatori jimgina tushumdan chiqib qolardi.
    expect(text).not.toContain('txnId');
    expect(text).toContain('s.source = :paidSource');
  });

  it('qaytarilgan (CANCELLED) obuna tushumga kirmaydi', async () => {
    const { service, sub } = build();

    await service.stats();

    // `CANCELLED` ni butun kodda faqat Payme qaytarishi yozadi
    // (`deactivateByProvider`), ya'ni bu holat = pul qaytib ketgan.
    const statuses = sub.createQueryBuilder.mock.results
      .flatMap((r: any) => r.value.where.mock.calls.concat(r.value.andWhere.mock.calls))
      .flatMap((call: any[]) => (call[1]?.statuses ? [call[1].statuses] : []));
    expect(statuses.length).toBeGreaterThan(0);
    for (const list of statuses) {
      expect(list).toEqual(['ACTIVE', 'EXPIRED']);
    }
  });
});

describe('AdminService.listSales (obunalar)', () => {
  const callWhere = (sub: any) => sub.findAndCount.mock.calls[0][0].where;

  it("default faqat to'langan obunalarni qaytaradi", async () => {
    const { service, sub } = build();
    await service.listSales({ type: SalesFilterType.SUBSCRIPTION, page: 1, limit: 20 } as any);
    expect(callWhere(sub).source).toBe(SubscriptionSource.PAYMENT);
  });

  it("source=gift faqat to'lovsiz berilganlarini qaytaradi", async () => {
    const { service, sub } = build();
    await service.listSales({
      type: SalesFilterType.SUBSCRIPTION,
      source: SalesFilterSource.GIFT,
      page: 1,
      limit: 20,
    } as any);
    // `Not(PAYMENT)` — REWARD, PRIZE va TRIAL hammasi tushadi.
    expect(JSON.stringify(callWhere(sub).source)).toContain(SubscriptionSource.PAYMENT);
    expect(callWhere(sub).source).not.toBe(SubscriptionSource.PAYMENT);
  });

  it("sovg'a qatorida summa nol, qiymat `giftValue` da qoladi", async () => {
    const { service, sub } = build();
    sub.findAndCount = jest.fn().mockResolvedValue([
      [
        {
          id: 'g1',
          planId: 'p1',
          userId: 'u1',
          amount: 34999,
          source: SubscriptionSource.REWARD,
          status: 'ACTIVE',
          createdAt: new Date('2026-11-20T00:00:00.000Z'),
        },
        {
          id: 's1',
          planId: 'p1',
          userId: 'u2',
          amount: 34999,
          source: SubscriptionSource.PAYMENT,
          status: 'ACTIVE',
          createdAt: new Date('2026-11-20T00:00:00.000Z'),
        },
      ],
      2,
    ]);

    const out: any = await service.listSales({
      type: SalesFilterType.SUBSCRIPTION,
      source: SalesFilterSource.ALL,
      page: 1,
      limit: 20,
    } as any);

    const [gift, sale] = out.items ?? out.data;
    // Panel ustun yig'indisini hisoblasa sovg'a tushumga qo'shilmaydi.
    expect(gift.amount).toBe(0);
    expect(gift.giftValue).toBe(34999);
    expect(gift.status).toBe('ACTIVE');
    expect(sale.amount).toBe(34999);
    expect(sale.giftValue).toBeNull();
    expect(sale.status).toBe('PAID');
  });

  it('source=all da saralash qo‘yilmaydi', async () => {
    const { service, sub } = build();
    await service.listSales({
      type: SalesFilterType.SUBSCRIPTION,
      source: SalesFilterSource.ALL,
      page: 1,
      limit: 20,
    } as any);
    expect(callWhere(sub).source).toBeUndefined();
  });
});
