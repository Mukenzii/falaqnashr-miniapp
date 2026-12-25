import {
  PROMO_ALPHABET,
  codeFromBytes,
  discountAmount,
  discountPercent,
  generateInputError,
  promoInputError,
  promoStatus,
} from './promo-code.rules';
import { PromoAppliesTo, PromoStatus, PromoType } from './promo-code.enum';

describe('promokod chegirmasi', () => {
  it('foizni butun so‘mga yaxlitlaydi', () => {
    // §7.1 misoli: 10% × 299 999 = 29 999,9 → 30 000.
    expect(discountAmount(299999, PromoType.PERCENT, 10)).toBe(30000);
  });

  it('qat‘iy chegirma narxdan oshmaydi', () => {
    // Aks holda yakuniy narx manfiy bo'lib ketardi.
    expect(discountAmount(20000, PromoType.FIXED, 50000)).toBe(20000);
  });

  it('100% chegirma narxni nolga tushiradi', () => {
    expect(discountAmount(50000, PromoType.PERCENT, 100)).toBe(50000);
  });

  it('narx bo‘lmasa chegirma yo‘q', () => {
    expect(discountAmount(0, PromoType.PERCENT, 10)).toBe(0);
    expect(discountAmount(-5, PromoType.FIXED, 10)).toBe(0);
  });

  it('foizni qat‘iy chegirma uchun ham hisoblaydi', () => {
    expect(discountPercent(200000, 50000)).toBe(25);
    expect(discountPercent(0, 100)).toBe(0);
  });
});

describe('promokod holati', () => {
  const base = {
    isActive: true,
    validFrom: null,
    validUntil: null,
    maxRedemptions: null,
    redemptionsCount: 0,
  };
  const now = new Date('2026-10-29T12:00:00.000Z');

  it('o‘chirilgan kod muddati o‘tgan bo‘lsa ham "o‘chirilgan"', () => {
    // Admin nima qilgani ko'rinib turishi kerak.
    const status = promoStatus(
      { ...base, isActive: false, validUntil: new Date('2026-01-01T00:00:00.000Z') },
      now,
    );
    expect(status).toBe(PromoStatus.DISABLED);
  });

  it('muddati o‘tgan', () => {
    expect(promoStatus({ ...base, validUntil: new Date('2026-10-29T11:59:59.000Z') }, now)).toBe(
      PromoStatus.EXPIRED,
    );
  });

  it('limit tugagan', () => {
    expect(promoStatus({ ...base, maxRedemptions: 5, redemptionsCount: 5 }, now)).toBe(
      PromoStatus.EXHAUSTED,
    );
  });

  it('rejada', () => {
    expect(promoStatus({ ...base, validFrom: new Date('2026-11-01T00:00:00.000Z') }, now)).toBe(
      PromoStatus.SCHEDULED,
    );
  });

  it('faol', () => {
    expect(
      promoStatus(
        {
          ...base,
          validFrom: new Date('2026-10-01T00:00:00.000Z'),
          validUntil: new Date('2026-12-01T00:00:00.000Z'),
          maxRedemptions: 10,
          redemptionsCount: 9,
        },
        now,
      ),
    ).toBe(PromoStatus.ACTIVE);
  });

  it('cheksiz limitda tugamaydi', () => {
    expect(promoStatus({ ...base, redemptionsCount: 100000 }, now)).toBe(PromoStatus.ACTIVE);
  });
});

describe('promokod maydonlari', () => {
  const base = {
    code: 'FALAQ10',
    type: PromoType.PERCENT,
    value: 10,
    appliesTo: PromoAppliesTo.SUBSCRIPTION,
    planIds: [],
    tierCodes: [],
    validFrom: null,
    validUntil: null,
    maxRedemptions: null,
    maxPerUser: null,
    minFinalAmount: null,
  };

  it('to‘g‘ri kod o‘tadi', () => {
    expect(promoInputError(base)).toBeNull();
  });

  it('kod shaklini tekshiradi', () => {
    expect(promoInputError({ ...base, code: 'ab' })).toBe('promo.invalid_code');
    expect(promoInputError({ ...base, code: 'falaq10' })).toBe('promo.invalid_code');
    expect(promoInputError({ ...base, code: 'FALAQ-10' })).toBe('promo.invalid_code');
  });

  it('foiz chegarasi 1–100', () => {
    expect(promoInputError({ ...base, value: 0 })).toBe('promo.invalid_percent');
    expect(promoInputError({ ...base, value: 101 })).toBe('promo.invalid_percent');
    expect(promoInputError({ ...base, value: 100 })).toBeNull();
  });

  it('qat‘iy chegirma kamida 1 so‘m', () => {
    expect(promoInputError({ ...base, type: PromoType.FIXED, value: 0 })).toBe(
      'promo.invalid_fixed',
    );
    // FIXED da 100 dan katta qiymat normal — bu so'm, foiz emas.
    expect(promoInputError({ ...base, type: PromoType.FIXED, value: 50000 })).toBeNull();
  });

  it('kitobga tegishli kodda tarif cheklovi bo‘lmaydi', () => {
    expect(
      promoInputError({
        ...base,
        appliesTo: PromoAppliesTo.BOOK,
        planIds: ['00000000-0000-4000-8000-000000000001'],
      }),
    ).toBe('promo.book_without_plans');
    expect(promoInputError({ ...base, appliesTo: PromoAppliesTo.BOOK, tierCodes: ['GOLD'] })).toBe(
      'promo.book_without_plans',
    );
  });

  it('muddat tartibini tekshiradi', () => {
    const from = new Date('2026-12-01T00:00:00.000Z');
    expect(promoInputError({ ...base, validFrom: from, validUntil: from })).toBe(
      'promo.invalid_period',
    );
    expect(
      promoInputError({
        ...base,
        validFrom: from,
        validUntil: new Date('2026-12-02T00:00:00.000Z'),
      }),
    ).toBeNull();
  });

  it('foydalanuvchi limiti umumiy limitdan oshmaydi', () => {
    expect(promoInputError({ ...base, maxRedemptions: 5, maxPerUser: 6 })).toBe(
      'promo.per_user_over_total',
    );
    expect(promoInputError({ ...base, maxRedemptions: 5, maxPerUser: 5 })).toBeNull();
    // Umumiy limit cheksiz bo'lsa — tekshiradigan narsa yo'q.
    expect(promoInputError({ ...base, maxRedemptions: null, maxPerUser: 1000 })).toBeNull();
  });
});

describe('ommaviy generatsiya chegaralari', () => {
  it('sonni tekshiradi', () => {
    expect(generateInputError(0, '', 8)).toBe('promo.invalid_count');
    expect(generateInputError(1001, '', 8)).toBe('promo.invalid_count');
    expect(generateInputError(1000, '', 8)).toBeNull();
  });

  it('prefiks shaklini tekshiradi', () => {
    expect(generateInputError(10, 'falaq', 8)).toBe('promo.invalid_prefix');
    expect(generateInputError(10, 'ABCDEFGHIJK', 4)).toBe('promo.invalid_prefix');
  });

  it('uzunlikni tekshiradi', () => {
    expect(generateInputError(10, '', 3)).toBe('promo.invalid_length');
    expect(generateInputError(10, '', 13)).toBe('promo.invalid_length');
  });

  it('prefiks + uzunlik 20 belgidan oshmaydi', () => {
    expect(generateInputError(10, 'ABCDEFGHIJ', 12)).toBe('promo.code_too_long');
    expect(generateInputError(10, 'ABCDEFGH', 12)).toBeNull();
  });
});

describe('kod generatsiyasi', () => {
  it('alifbodan tashqari belgi chiqarmaydi', () => {
    const bytes = Uint8Array.from(Array.from({ length: 256 }, (_, index) => index));
    const code = codeFromBytes(bytes, 256);
    expect(code).toHaveLength(256);
    for (const char of code) expect(PROMO_ALPHABET).toContain(char);
  });

  it('chalkashadigan belgilar alifboda yo‘q', () => {
    for (const char of ['0', 'O', '1', 'I']) {
      expect(PROMO_ALPHABET).not.toContain(char);
    }
  });

  it('alifbo 256 ga butun bo‘linadi — taqsimot xolis', () => {
    // Aks holda `byte % n` birinchi belgilarga ko'proq tushardi.
    expect(256 % PROMO_ALPHABET.length).toBe(0);
  });

  it('bir xil baytdan bir xil kod', () => {
    const bytes = Uint8Array.from([0, 1, 2, 3]);
    expect(codeFromBytes(bytes, 4)).toBe(codeFromBytes(bytes, 4));
  });
});
