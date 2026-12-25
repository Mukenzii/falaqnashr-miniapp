import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreatePromoCodeDto, GeneratePromoCodesDto, ValidatePromoCodeDto } from './promo-code.dto';

/**
 * DTO darajasidagi tekshiruvlar.
 *
 * Nega kerak: service testi DTO'ni chetlab o'tib obyekt uzatadi,
 * ya'ni `ValidationPipe` rad etadigan tana ham testda o'tib ketardi.
 * Aynan shu sabab `generate` hujjatdagi tanani rad etishi
 * sezilmagan.
 */
function errorsOf(cls: new () => object, body: unknown): string[] {
  const instance = plainToInstance(cls, body, { enableImplicitConversion: true });
  return validateSync(instance as object, {
    whitelist: true,
    forbidNonWhitelisted: true,
  }).map((error) => error.property);
}

describe('promokod DTO', () => {
  describe('generatsiya', () => {
    /** §7.3 dagi tana — aynan shu shaklda qabul qilinishi kerak. */
    const documented = {
      count: 50,
      prefix: 'FALAQ',
      length: 8,
      type: 'PERCENT',
      value: 10,
      appliesTo: 'SUBSCRIPTION',
      planIds: [],
      tierCodes: ['GOLD'],
      validFrom: null,
      validUntil: '2026-12-31T18:59:59.000Z',
      maxRedemptions: 1,
      maxPerUser: 1,
      firstPurchaseOnly: false,
      source: 'CAMPAIGN',
      note: 'Telegram konkurs',
      isActive: true,
    };

    it('hujjatdagi tanani qabul qiladi', () => {
      expect(errorsOf(GeneratePromoCodesDto, documented)).toEqual([]);
    });

    it('`code` yuborilsa rad etadi — kodni server yaratadi', () => {
      // `forbidNonWhitelisted`: ortiqcha maydon jim tashlanmaydi.
      expect(errorsOf(GeneratePromoCodesDto, { ...documented, code: 'FALAQ10' })).toEqual(['code']);
    });

    it('chegaralarni tekshiradi', () => {
      expect(errorsOf(GeneratePromoCodesDto, { ...documented, count: 0 })).toEqual(['count']);
      expect(errorsOf(GeneratePromoCodesDto, { ...documented, count: 1001 })).toEqual(['count']);
      expect(errorsOf(GeneratePromoCodesDto, { ...documented, length: 3 })).toEqual(['length']);
      // 10 belgidan uzun va ruxsat etilmagan belgi — rad etiladi.
      expect(errorsOf(GeneratePromoCodesDto, { ...documented, prefix: 'ABCDEFGHIJK' })).toEqual([
        'prefix',
      ]);
      expect(errorsOf(GeneratePromoCodesDto, { ...documented, prefix: 'FA-LAQ' })).toEqual([
        'prefix',
      ]);
    });

    it('kichik harfli prefiksni rad etmaydi, katta harfga keltiradi', () => {
      const instance = plainToInstance(GeneratePromoCodesDto, { ...documented, prefix: 'falaq' });
      expect(instance.prefix).toBe('FALAQ');
      expect(validateSync(instance)).toEqual([]);
    });
  });

  describe('yaratish', () => {
    const documented = {
      code: 'FALAQ10',
      type: 'PERCENT',
      value: 10,
      appliesTo: 'SUBSCRIPTION',
    };

    it('eng kichik tanani qabul qiladi', () => {
      expect(errorsOf(CreatePromoCodeDto, documented)).toEqual([]);
    });

    it('kodni katta harfga keltiradi', () => {
      const instance = plainToInstance(CreatePromoCodeDto, { ...documented, code: ' falaq10 ' });
      expect(instance.code).toBe('FALAQ10');
      expect(validateSync(instance)).toEqual([]);
    });

    it('noto‘g‘ri kod shaklini rad etadi', () => {
      expect(errorsOf(CreatePromoCodeDto, { ...documented, code: 'AB' })).toEqual(['code']);
      expect(errorsOf(CreatePromoCodeDto, { ...documented, code: 'FALAQ-10' })).toEqual(['code']);
    });

    it('`null` ruxsat etilgan maydonlarni qabul qiladi', () => {
      expect(
        errorsOf(CreatePromoCodeDto, {
          ...documented,
          validFrom: null,
          validUntil: null,
          maxRedemptions: null,
          maxPerUser: null,
          ownerUserId: null,
          note: null,
        }),
      ).toEqual([]);
    });

    it('hisoblanadigan maydonlarni yozishga yo‘l qo‘ymaydi', () => {
      // `redemptionsCount`/`totalDiscountAmount` — ustun ham emas.
      expect(errorsOf(CreatePromoCodeDto, { ...documented, redemptionsCount: 100 })).toEqual([
        'redemptionsCount',
      ]);
    });
  });

  describe('tekshirish', () => {
    it('kodni katta harfga keltiradi', () => {
      const instance = plainToInstance(ValidatePromoCodeDto, { code: 'falaq10' });
      expect(instance.code).toBe('FALAQ10');
    });

    it('foydalanuvchi id‘sini qabul qilmaydi — JWT dan olinadi', () => {
      expect(errorsOf(ValidatePromoCodeDto, { code: 'FALAQ10', userId: 'x' })).toEqual(['userId']);
    });
  });
});
