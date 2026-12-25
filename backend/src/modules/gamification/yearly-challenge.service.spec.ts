import { YearlyChallengeService } from './yearly-challenge.service';
import { DEFAULT_YEARLY_CHALLENGE } from './yearly-challenge';

/**
 * Marafon xizmati — A1/A2 qarorlari (2026-11-05).
 *
 * Uchta narsa birga ishlashi kerak: yil bo'yicha maqsad,
 * launch oynasi va eski (v1) o'qishlarning sanalishi.
 */
describe('YearlyChallengeService', () => {
  const make = (
    over: Partial<typeof DEFAULT_YEARLY_CHALLENGE> = {},
    counts: { verified?: number; legacy?: number } = {},
    registeredDay = '2026-01-10',
  ) => {
    const booksFinished = jest.fn().mockResolvedValue(counts.verified ?? 0);
    const booksFinishedBeforeLaunch = jest.fn().mockResolvedValue(counts.legacy ?? 0);
    const service = new YearlyChallengeService(
      {
        getYearlyChallenge: jest.fn().mockResolvedValue({ ...DEFAULT_YEARLY_CHALLENGE, ...over }),
      } as never,
      { booksFinished, booksFinishedBeforeLaunch } as never,
      { query: jest.fn().mockResolvedValue([{ day: registeredDay }]) } as never,
    );
    return { service, booksFinished, booksFinishedBeforeLaunch };
  };

  it('2026 maqsadi — 4 kitob (mini-marafon)', async () => {
    const { service } = make();

    const view = await service.view('u-1', 2026);

    expect(view.targetBooks).toBe(4);
  });

  it("ro'yxatda yo'q yil standart 24 ni oladi", async () => {
    // 2027-yil 1-yanvarda hech kim hech narsa o'zgartirmasa ham
    // marafon o'zi to'liq yilga qaytadi.
    const { service } = make();

    const view = await service.view('u-1', 2027);

    expect(view.targetBooks).toBe(24);
  });

  it("eski (v1) o'qishlar sanaladi — `startDate` berilgan bo'lsa", async () => {
    const { service, booksFinishedBeforeLaunch } = make(
      { startDate: '2026-11-01' },
      { verified: 1, legacy: 2 },
    );

    const view = await service.view('u-1', 2026);

    expect(view.finishedBooks).toBe(3);
    expect(booksFinishedBeforeLaunch).toHaveBeenCalledWith(
      'u-1',
      { from: '2026-01-01', to: '2026-12-31' },
      '2026-11-01',
    );
  });

  it("`startDate` yo'q bo'lsa eski o'qishlar sanalmaydi", async () => {
    // Chegara yo'q paytda forjlangan yozuvni haqiqiydan ajratib
    // bo'lmaydi: `PUT /books/:id/progress` bilan marafonni bir
    // necha so'rovda yakunlash mumkin bo'lardi.
    const { service, booksFinishedBeforeLaunch } = make({ startDate: null }, { verified: 1 });

    const view = await service.view('u-1', 2026);

    expect(view.finishedBooks).toBe(1);
    expect(booksFinishedBeforeLaunch).not.toHaveBeenCalled();
  });

  it("oyna boshi — launch va ro'yxatdan o'tish kunining kattasi", async () => {
    // Launch 1-noyabr, foydalanuvchi 20-dekabrda qo'shilgan:
    // uning rejasi 20-dekabrdan boshlanadi, ya'ni darhol
    // "ortda" bo'lib qolmaydi.
    const { service } = make({ startDate: '2026-11-01' }, {}, '2026-12-31');

    const view = await service.view('u-1', 2026);

    expect(view.expectedByToday).toBe(0);
    expect(view.aheadBy).toBe(0);
  });

  it("`startDate` yo'q bo'lsa hech kim ortda emas", async () => {
    // Prodda 12 000+ foydalanuvchining ro'yxat kuni o'tgan
    // yillarda. Ilgari oyna shu kundan olinar, ya'ni 1-yanvarga
    // tushib, hamma "3 kitob ortda" ni ko'rardi — operator launch
    // kunini yozishni unutsa, tuzatilgan muammo qaytardi.
    const { service } = make({ startDate: null }, {}, '2024-05-01');

    const view = await service.view('u-1', new Date().getUTCFullYear());

    expect(view.expectedByToday).toBe(0);
    expect(view.aheadBy).toBe(0);
  });
});
