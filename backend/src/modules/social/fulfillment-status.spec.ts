import { FulfillmentStatus } from './fulfillment.entity';
import { canTransition, needsReason, validateShipping } from './fulfillment-status';

const S = FulfillmentStatus;

describe('canTransition', () => {
  it('navbatdagi odatiy yo‘l', () => {
    expect(canTransition(S.PENDING_CLAIM, S.PENDING_FULFILLMENT)).toBe(true);
    expect(canTransition(S.PENDING_FULFILLMENT, S.SHIPPED)).toBe(true);
    expect(canTransition(S.SHIPPED, S.DELIVERED)).toBe(true);
  });

  it('qo‘lda topshirish — jo‘natishsiz ham yetkazilgan', () => {
    expect(canTransition(S.PENDING_FULFILLMENT, S.DELIVERED)).toBe(true);
  });

  it('bekor qilish deyarli har joydan mumkin', () => {
    for (const from of [S.PENDING_CLAIM, S.PENDING_FULFILLMENT, S.SHIPPED, S.FAILED]) {
      expect(canTransition(from, S.CANCELLED)).toBe(true);
    }
  });

  it('yakuniy holatlardan chiqish yo‘q', () => {
    for (const to of Object.values(S)) {
      expect(canTransition(S.DELIVERED, to)).toBe(false);
      expect(canTransition(S.CANCELLED, to)).toBe(false);
    }
  });

  it('orqaga qaytish mumkin emas', () => {
    expect(canTransition(S.SHIPPED, S.PENDING_FULFILLMENT)).toBe(false);
    expect(canTransition(S.PENDING_FULFILLMENT, S.PENDING_CLAIM)).toBe(false);
  });

  it('`FAILED` dan qayta berish', () => {
    expect(canTransition(S.FAILED, S.DELIVERED)).toBe(true);
    expect(canTransition(S.FAILED, S.SHIPPED)).toBe(false);
  });
});

describe('needsReason', () => {
  it('faqat bekor qilishda', () => {
    expect(needsReason(S.CANCELLED)).toBe(true);
    expect(needsReason(S.SHIPPED)).toBe(false);
  });
});

describe('validateShipping', () => {
  /** `regions` sozlamasidan keladigan faol kodlar. */
  const codes = new Set(['UZ-SA', 'UZ-TK']);

  const ok = {
    fullName: 'Bekzod Rahimov',
    phone: '+998901234567',
    regionCode: 'UZ-SA',
    regionName: 'Samarqand',
    district: null,
    address: "Registon ko'chasi, 12-uy",
    comment: null,
  };

  it('to‘liq manzil qabul qilinadi', () => {
    expect(validateShipping(ok, true, codes)).toEqual([]);
  });

  it('manzilsiz yozuv rad etiladi', () => {
    expect(validateShipping(null, true, codes)).toHaveLength(1);
  });

  it('telefon shakli tekshiriladi', () => {
    expect(validateShipping({ ...ok, phone: '901234567' }, true, codes).join()).toContain('phone');
    expect(validateShipping({ ...ok, phone: '+7901234567' }, true, codes).join()).toContain(
      'phone',
    );
  });

  it('viloyat kodi ro‘yxatdan bo‘lishi kerak', () => {
    // Nom emas, **kod** yuboriladi: nom sozlamada o'zgarishi mumkin.
    expect(validateShipping({ ...ok, regionCode: 'Samarqand' }, true, codes).join()).toContain(
      'regionCode',
    );
    expect(validateShipping({ ...ok, regionCode: 'UZ-ZZ' }, true, codes).join()).toContain(
      'regionCode',
    );
    expect(validateShipping({ ...ok, regionCode: null }, true, codes).join()).toContain(
      'regionCode',
    );
  });

  it('ro‘yxat bo‘sh bo‘lsa hech bir kod o‘tmaydi', () => {
    // Sozlama o'qilmagan holatda manzil jimgina qabul qilinmasin.
    expect(validateShipping(ok, true).join()).toContain('regionCode');
  });

  it('`requiresAddress: false` da viloyat va manzil shart emas', () => {
    const contactOnly = { ...ok, regionCode: null, regionName: null, address: null };

    expect(validateShipping(contactOnly, false, codes)).toEqual([]);
    // Ism va telefon esa baribir kerak — operator bog'lanadi.
    expect(validateShipping({ ...contactOnly, fullName: '  ' }, false, codes).join()).toContain(
      'fullName',
    );
  });
});
