import { TrafficSourcesController } from './traffic-sources.controller';

/** Ochiq havola endpoint'i faqat hozir ishlaydigan promokodni taklif qiladi. */
describe('GET /traffic-sources/:code', () => {
  const DAY = 24 * 60 * 60 * 1000;

  function build(promo: Record<string, unknown> | null) {
    const sources = {
      activeByCode: jest.fn().mockResolvedValue({ code: 'insta', promoCodeId: 'p-1' }),
    };
    const promos = { findOne: jest.fn().mockResolvedValue(promo) };
    return new TrafficSourcesController(sources as never, promos as never);
  }

  const base = { code: 'FALAQ10', validFrom: null, validUntil: null };

  it('amaldagi kodni qaytaradi', async () => {
    await expect(build(base).landing('insta')).resolves.toEqual({
      code: 'insta',
      promoCode: 'FALAQ10',
    });
  });

  it('muddati o‘tgan kodni taklif qilmaydi', async () => {
    // Ilova "chegirma bor" deb ko'rsatib, to'lovda `400` olardi.
    const expired = { ...base, validUntil: new Date(Date.now() - DAY) };

    await expect(build(expired).landing('insta')).resolves.toEqual({
      code: 'insta',
      promoCode: null,
    });
  });

  it('hali boshlanmagan kodni taklif qilmaydi', async () => {
    const scheduled = { ...base, validFrom: new Date(Date.now() + DAY) };

    await expect(build(scheduled).landing('insta')).resolves.toEqual({
      code: 'insta',
      promoCode: null,
    });
  });

  it('noto‘g‘ri kod xato bermaydi', async () => {
    // Havolani kim yozgani noma'lum — ilova yiqilmasligi kerak.
    await expect(build(base).landing('---')).resolves.toEqual({ code: '', promoCode: null });
  });
});
