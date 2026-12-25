import { CelebrationType } from './celebration.enum';
import { CelebrationNotifierService } from './celebration-notifier.service';

describe('CelebrationNotifierService', () => {
  let dataSource: any;
  let templates: any;
  let service: CelebrationNotifierService;
  let claimed: any[];

  const NOW = new Date('2026-11-02T10:00:00.000Z');

  beforeEach(() => {
    claimed = [];
    dataSource = {
      // **Drayverning haqiqiy shakli**: TypeORM `UPDATE` uchun
      // (`RETURNING` bo'lsa ham) `[rows, affected]` qaytaradi.
      // Mock buni `rows` deb bergani uchun servisdagi xato
      // ko'rinmay qolgan edi — har yurishda `length === 2` bo'lar
      // va hech narsa yuborilmasdi.
      query: jest.fn(async (sql: string) => {
        if (sql.includes('notified_at = NULL')) return [[], 0];
        if (sql.includes('created_at <=')) return [[], 0];
        return [claimed, claimed.length];
      }),
    };
    templates = { send: jest.fn().mockResolvedValue({ sent: true, pushed: true }) };
    service = new CelebrationNotifierService(dataSource, templates);
  });

  it("band qilingan qatorlarni shablon bo'yicha yuboradi", async () => {
    claimed = [
      {
        id: 'c-1',
        user_id: 'u-1',
        type: CelebrationType.BADGE_UNLOCKED,
        payload: { badge: { name: { uz: 'Ilk qadam' }, iconUrl: 'https://x/b.png' }, acorns: 20 },
      },
    ];

    const result = await service.scan(NOW);

    expect(result).toEqual({ claimed: 1, sent: 1, expired: 0, deferred: 0 });
    expect(templates.send).toHaveBeenCalledWith('BADGE', 'u-1', {
      badge: { uz: 'Ilk qadam' },
      imageUrl: 'https://x/b.png',
      acorns: 20,
    });
  });

  /**
   * Qator yuborishdan **oldin** band qilinadi, aks holda parallel
   * ishga tushgan ikki ishchi bitta yutuq uchun ikkita push
   * yuborardi.
   */
  it('qatorlarni `UPDATE ... RETURNING` bilan band qiladi', async () => {
    claimed = [{ id: 'c-1', user_id: 'u-1', type: CelebrationType.LEVEL_UP, payload: {} }];

    await service.scan(NOW);

    const claim = dataSource.query.mock.calls.find((call: any[]) => call[0].includes('RETURNING'));
    expect(claim[0]).toContain('UPDATE celebrations SET notified_at');
    expect(claim[0]).toContain('FOR UPDATE SKIP LOCKED');
    expect(claim[0]).toContain('notified_at IS NULL');
  });

  it('eskirgan qatorlarni yubormasdan yopadi', async () => {
    dataSource.query = jest.fn(async (sql: string) => {
      if (sql.includes('created_at <=')) return [[], 12];
      return [[], 0];
    });

    const result = await service.scan(NOW);

    expect(result.expired).toBe(12);
    expect(templates.send).not.toHaveBeenCalled();
    // Yopish chegarasi 24 soat va `claim` dagi bilan bir xil
    // bo'lishi shart — orasiga tushgan qator na yuborilar, na
    // yopilardi.
    const [expireCall, claimCall] = dataSource.query.mock.calls;
    expect(expireCall[1][1]).toEqual(new Date('2026-11-01T10:00:00.000Z'));
    expect(claimCall[1][1]).toEqual(expireCall[1][1]);
  });

  it("bildirishnoma kerak bo'lmagan turni o'tkazib yuboradi", async () => {
    claimed = [{ id: 'c-1', user_id: 'u-1', type: CelebrationType.GOAL_REACHED, payload: {} }];

    const result = await service.scan(NOW);

    expect(result).toEqual({ claimed: 1, sent: 0, expired: 0, deferred: 0 });
    expect(templates.send).not.toHaveBeenCalled();
  });

  it('yuborilmagan (opt-out) hodisa qayta urinilmaydi — qator band qilingan', async () => {
    claimed = [
      { id: 'c-1', user_id: 'u-1', type: CelebrationType.STREAK_RESET, payload: { bestStreak: 5 } },
    ];
    templates.send.mockResolvedValue({ sent: false, pushed: false, reason: 'OPTED_OUT' });

    const result = await service.scan(NOW);

    expect(result.sent).toBe(0);
    // `notified_at` band qilishda allaqachon to'ldirilgan, ya'ni
    // keyingi yurish bu qatorni olmaydi.
    expect(
      dataSource.query.mock.calls.filter((call: any[]) => call[0].includes('RETURNING')),
    ).toHaveLength(1);
  });

  it("ko'p qatorni partiyalab yuboradi", async () => {
    claimed = Array.from({ length: 25 }, (_, index) => ({
      id: `c-${index}`,
      user_id: `u-${index}`,
      type: CelebrationType.STREAK_MILESTONE,
      payload: { streakDays: 7, acorns: 30 },
    }));

    const result = await service.scan(NOW);

    expect(result.sent).toBe(25);
    expect(templates.send).toHaveBeenCalledTimes(25);
  });

  /**
   * Regressiya: `claim` natijasi `[rows, affected]` deb o'qilmasa
   * har yurishda ikkita soxta "qator" chiqar va hech narsa
   * yuborilmasdi — #9 ning o'zi qaytib kelardi.
   */
  it("drayverning `[rows, affected]` shaklini to'g'ri o'qiydi", async () => {
    claimed = [
      {
        id: 'c-1',
        user_id: 'u-1',
        type: CelebrationType.STREAK_MILESTONE,
        payload: { streakDays: 7, acorns: 30 },
      },
      {
        id: 'c-2',
        user_id: 'u-2',
        type: CelebrationType.STREAK_MILESTONE,
        payload: { streakDays: 7, acorns: 30 },
      },
    ];

    const result = await service.scan(NOW);

    expect(result.claimed).toBe(2);
    expect(result.sent).toBe(2);
    expect(templates.send).toHaveBeenNthCalledWith(
      1,
      'STREAK_MILESTONE',
      'u-1',
      expect.any(Object),
    );
    expect(templates.send).toHaveBeenNthCalledWith(
      2,
      'STREAK_MILESTONE',
      'u-2',
      expect.any(Object),
    );
  });

  it("shabloni yo'q hodisani band qilishdan bo'shatadi (keyinroq urinadi)", async () => {
    claimed = [{ id: 'c-7', user_id: 'u-1', type: CelebrationType.BADGE_UNLOCKED, payload: {} }];
    templates.send.mockResolvedValue({ sent: false, pushed: false, reason: 'UNKNOWN_CODE' });

    const result = await service.scan(NOW);

    expect(result.deferred).toBe(1);
    const release = dataSource.query.mock.calls.find((call: any[]) =>
      call[0].includes('notified_at = NULL'),
    );
    expect(release).toBeDefined();
    expect(release[1]).toEqual([['c-7']]);
  });

  it("o'chirilgan shablonni ham bo'shatadi", async () => {
    claimed = [{ id: 'c-8', user_id: 'u-1', type: CelebrationType.LEVEL_UP, payload: {} }];
    templates.send.mockResolvedValue({ sent: false, pushed: false, reason: 'INACTIVE' });

    expect((await service.scan(NOW)).deferred).toBe(1);
  });

  it("foydalanuvchi o'chirgan turni bo'shatmaydi (tugal sabab)", async () => {
    claimed = [{ id: 'c-9', user_id: 'u-1', type: CelebrationType.LEVEL_UP, payload: {} }];
    templates.send.mockResolvedValue({ sent: false, pushed: false, reason: 'OPTED_OUT' });

    const result = await service.scan(NOW);

    expect(result.deferred).toBe(0);
    expect(
      dataSource.query.mock.calls.some((call: any[]) => call[0].includes('notified_at = NULL')),
    ).toBe(false);
  });

  it("bo'sh navbatda hech narsa qilmaydi", async () => {
    const result = await service.scan(NOW);
    expect(result).toEqual({ claimed: 0, sent: 0, expired: 0, deferred: 0 });
    expect(templates.send).not.toHaveBeenCalled();
  });
});
