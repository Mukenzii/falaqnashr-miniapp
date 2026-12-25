import { ReviewSettingsService } from './review-settings.service';

/**
 * Sozlama **o'qilmaganda** qaysi rejim ishlatiladi.
 *
 * "O'qiy olmadim" bilan "sozlama yo'q" bir narsa emas: ikkinchisida
 * standart `POST` ataylab tanlangan, birinchisida rejim noma'lum.
 * Noma'lum holatda `PRE` — chiqib ketgan sharhni qaytarib bo'lmaydi,
 * bundan tashqari `recalculate` ko'rinadigan holatlardan kitob
 * ko'rsatkichlarini **bazaga yozadi**.
 */
describe('ReviewSettingsService — sozlama o‘qilmagan holat', () => {
  const build = (get: jest.Mock) =>
    new ReviewSettingsService({ get } as never, { getEarnRules: jest.fn() } as never);

  it('sovuq keshda xato bo‘lsa `PRE` ishlatiladi', async () => {
    const service = build(jest.fn().mockRejectedValue(new Error('baza')));

    expect((await service.getModeration()).mode).toBe('PRE');
  });

  it('oxirgi muvaffaqiyatli qiymat xotirada bo‘lsa — o‘sha', async () => {
    // Bir lahzalik xato admin tanlagan rejimni almashtirmasin.
    const get = jest
      .fn()
      .mockResolvedValueOnce({ moderationMode: 'POST' })
      .mockRejectedValue(new Error('baza'));
    const service = build(get);

    expect((await service.getModeration()).mode).toBe('POST');
    // Keshni eskirtirib, ikkinchi (yiqiladigan) o'qishga majburlaymiz.
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 10 * 60_000);
    expect((await service.getModeration()).mode).toBe('POST');
    jest.restoreAllMocks();
  });

  it('`requiresCompletion` xatoda to‘smaydi', async () => {
    // Bu yerda xavfsiz taraf teskari: sozlama o'qilmagani uchun
    // odamni baho qoldirishdan to'sib qo'yish nomutanosib.
    const service = build(jest.fn().mockRejectedValue(new Error('baza')));

    expect(await service.requiresCompletion()).toBe(false);
  });
});
