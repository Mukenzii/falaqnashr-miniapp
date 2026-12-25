import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { BannerTarget } from './banner-target.enum';
import { BannerAudience, BannerV2Target, BannerVariant } from './banner-v2.enum';
import { BannerV2MetaService, DEFAULT_TITLE_TEMPLATE } from './banner-v2-meta.service';
import {
  ANONYMOUS_VIEWER,
  BannerV2ProjectionService,
  isVisibleTo,
  viewerFromFormats,
} from './banner-v2-projection.service';
import { PutBannerV2MetaDto } from './dto/banner-v2-meta.dto';

const BANNER = 'ba111111-1111-4111-8111-111111111111';
const PLAN = 'p1111111-1111-4111-8111-111111111111';

const dto = (over: Partial<PutBannerV2MetaDto> = {}): PutBannerV2MetaDto => ({
  variant: BannerVariant.IMAGE,
  audience: BannerAudience.ALL,
  ...over,
});

describe('isVisibleTo', () => {
  const sub = { isSubscriber: true, isGold: false };
  const gold = { isSubscriber: true, isGold: true };

  it.each([
    [BannerAudience.ALL, ANONYMOUS_VIEWER, true],
    [BannerAudience.ALL, gold, true],
    [BannerAudience.NON_SUBSCRIBER, ANONYMOUS_VIEWER, true],
    [BannerAudience.NON_SUBSCRIBER, sub, false],
    [BannerAudience.SUBSCRIBER, ANONYMOUS_VIEWER, false],
    [BannerAudience.SUBSCRIBER, sub, true],
    // Silver obunachi ham Gold emas — unga Gold taklifi ko'rinadi.
    [BannerAudience.NON_GOLD, sub, true],
    [BannerAudience.NON_GOLD, gold, false],
    [BannerAudience.NON_GOLD, ANONYMOUS_VIEWER, true],
  ])('%s + %o → %s', (audience, viewer, expected) => {
    expect(isVisibleTo(audience, viewer)).toBe(expected);
  });
});

describe('viewerFromFormats', () => {
  // "Gold" — audio qamrovi (BACKEND_API.md §3.17).
  it('audio qamrovi Gold deb o‘qiladi', () => {
    expect(viewerFromFormats([BookFormat.EBOOK, BookFormat.AUDIO])).toEqual({
      isSubscriber: true,
      isGold: true,
    });
  });

  it('faqat e-kitob — obunachi, lekin Gold emas', () => {
    expect(viewerFromFormats([BookFormat.EBOOK])).toEqual({ isSubscriber: true, isGold: false });
  });

  it("formatsiz — obunasi yo'q", () => {
    expect(viewerFromFormats([])).toEqual({ isSubscriber: false, isGold: false });
  });
});

describe('BannerV2MetaService', () => {
  let repo: Record<string, jest.Mock>;
  let bannerRepo: Record<string, jest.Mock>;
  let planRepo: Record<string, jest.Mock>;
  let service: BannerV2MetaService;
  let saved: Record<string, unknown> | null;
  let banner: Record<string, unknown>;

  beforeEach(() => {
    saved = null;
    banner = { id: BANNER, targetType: BannerTarget.BOOK, targetBookId: 'b1' };
    repo = {
      findOne: jest.fn(() => Promise.resolve(saved)),
      findOneOrFail: jest.fn(() => Promise.resolve(saved)),
      find: jest.fn().mockResolvedValue([]),
      upsert: jest.fn((value) => {
        saved = { ...value, updatedAt: new Date('2026-10-26T00:00:00Z') };
        return Promise.resolve(undefined);
      }),
    };
    bannerRepo = { findOne: jest.fn(() => Promise.resolve(banner)) };
    planRepo = { exists: jest.fn().mockResolvedValue(true) };
    service = new BannerV2MetaService(repo as never, bannerRepo as never, planRepo as never);
  });

  it("saqlanmagan bo'lsa null (404 emas)", async () => {
    await expect(service.find(BANNER)).resolves.toBeNull();
  });

  it("banner yo'q bo'lsa 404", async () => {
    bannerRepo.findOne.mockResolvedValue(null);
    await expect(service.find(BANNER)).rejects.toBeInstanceOf(NotFoundException);
  });

  describe('maqsad', () => {
    it('PLAN da tarif majburiy', async () => {
      await expect(
        service.put(BANNER, dto({ targetType: BannerV2Target.PLAN })),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it("mavjud bo'lmagan tarif 400", async () => {
      planRepo.exists.mockResolvedValue(false);
      await expect(
        service.put(BANNER, dto({ targetType: BannerV2Target.PLAN, targetPlanId: PLAN })),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    // Unutilgan qiymat qolsa, ilova noto'g'ri tarif sahifasini ochardi.
    it('boshqa maqsadda targetPlanId tozalanadi', async () => {
      await service.put(BANNER, dto({ targetType: BannerV2Target.REWARDS, targetPlanId: PLAN }));

      expect(repo.upsert.mock.calls[0][0].targetPlanId).toBeNull();
    });

    // `BOOK_LISTEN` manzil sifatida bannerning `targetBookId` sini
    // ishlatadi — v1 turi BOOK bo'lmasa hech qayerga bormasdi.
    it('BOOK_LISTEN kitobga bog‘lanmagan bannerda 400', async () => {
      banner.targetType = BannerTarget.URL;

      await expect(
        service.put(BANNER, dto({ targetType: BannerV2Target.BOOK_LISTEN })),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('BOOK_LISTEN kitob bannerida o‘tadi', async () => {
      await expect(
        service.put(BANNER, dto({ targetType: BannerV2Target.BOOK_LISTEN })),
      ).resolves.toBeDefined();
    });
  });

  describe('autoTitle', () => {
    it('faqat PLAN_PROMO + PLAN da yoqiladi', async () => {
      await expect(
        service.put(BANNER, dto({ autoTitle: true, variant: BannerVariant.IMAGE })),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('to‘g‘ri kombinatsiyada saqlanadi', async () => {
      await service.put(
        BANNER,
        dto({
          autoTitle: true,
          variant: BannerVariant.PLAN_PROMO,
          targetType: BannerV2Target.PLAN,
          targetPlanId: PLAN,
        }),
      );

      expect(repo.upsert.mock.calls[0][0].autoTitle).toBe(true);
    });
  });

  // Noma'lum o'rin egasi ilovada xom holda ("{price}") ko'rinib qolardi.
  it('shablonda begona o‘rin egasi 400', async () => {
    await expect(
      service.put(BANNER, dto({ titleTemplate: { uz: '{price} so‘m' } })),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('{percent} ruxsat etiladi', async () => {
    await expect(
      service.put(BANNER, dto({ titleTemplate: { uz: '{percent}% tejang' } })),
    ).resolves.toBeDefined();
  });
});

// `@ValidateNested()` bo'lmasa class-validator ichki obyektga umuman
// tushmaydi va `LocalizedTextMax` cheklovlari ishlamay qoladi —
// `@Type()` baribir ishlagani uchun kod to'g'ridek ko'rinadi.
describe('PutBannerV2MetaDto — ko‘p tilli maydonlar', () => {
  const check = (payload: Record<string, unknown>) =>
    validateSync(
      plainToInstance(PutBannerV2MetaDto, {
        variant: BannerVariant.IMAGE,
        audience: BannerAudience.ALL,
        ...payload,
      }),
      { whitelist: true, forbidNonWhitelisted: true },
    );

  it.each([
    ['eyebrow', 24],
    ['ctaLabel', 16],
    ['titleTemplate', 60],
  ])('%s uzunligi cheklanadi', (field, max) => {
    expect(check({ [field]: { uz: 'x'.repeat(max + 1) } })).not.toHaveLength(0);
    expect(check({ [field]: { uz: 'x'.repeat(max) } })).toHaveLength(0);
  });

  it('satr bo‘lmagan qiymat rad etiladi', () => {
    expect(check({ titleTemplate: { uz: 12345 } })).not.toHaveLength(0);
  });

  it('noma‘lum til kaliti rad etiladi', () => {
    expect(check({ eyebrow: { uz: 'ok', xx: 'begona' } })).not.toHaveLength(0);
  });

  it('massiv rad etiladi', () => {
    expect(check({ eyebrow: [{ uz: 'ok' }] })).not.toHaveLength(0);
  });
});

describe('BannerV2ProjectionService', () => {
  let metaService: Record<string, jest.Mock>;
  let planRepo: Record<string, jest.Mock>;
  let service: BannerV2ProjectionService;
  let metas: Map<string, unknown>;

  const banner = (over: Record<string, unknown> = {}) =>
    ({
      id: BANNER,
      title: { uz: 'Qo‘lda yozilgan' },
      targetType: BannerTarget.BOOK,
      ...over,
    }) as never;

  const enrichOne = () => service.enrich([banner()]);

  beforeEach(() => {
    metas = new Map();
    metaService = { findMany: jest.fn(() => Promise.resolve(metas)) };
    planRepo = {
      find: jest.fn().mockResolvedValue([{ id: PLAN, discountPercent: 20, isActive: true }]),
    };
    service = new BannerV2ProjectionService(metaService as never, planRepo as never);
  });

  it("meta yo'q banner standart qiymat oladi", async () => {
    const [result] = await enrichOne();

    expect(result).toMatchObject({
      variant: BannerVariant.IMAGE,
      audience: BannerAudience.ALL,
      eyebrow: null,
    });
  });

  // Standart `targetType` — `null`; uni yoyib yuborsak, meta'si yo'q
  // mavjud bannerlar v1 ilovada bosilmaydigan bo'lib qolardi.
  it("meta yo'q bannerning v1 maqsadi saqlanadi", async () => {
    const [result] = await enrichOne();

    expect((result as never as { targetType: string }).targetType).toBe(BannerTarget.BOOK);
  });

  // Filtr keshdan keyin: boyitish hamma uchun bir xil, ko'rinadigan
  // qism esa foydalanuvchiga bog'liq.
  it('auditoriya bo‘yicha filtrlaydi', async () => {
    metas.set(BANNER, { bannerId: BANNER, audience: BannerAudience.SUBSCRIBER });
    const enriched = await service.enrich([banner()]);

    expect(service.filterByAudience(enriched, ANONYMOUS_VIEWER)).toEqual([]);
    expect(service.filterByAudience(enriched, { isSubscriber: true, isGold: false })).toHaveLength(
      1,
    );
  });

  // v2 maqsadi berilmasa v1 niki qoladi — ikkala ilova bitta
  // maydondan o'qiydi.
  it('v2 maqsadi yo‘q bo‘lsa v1 niki qoladi', async () => {
    metas.set(BANNER, { bannerId: BANNER, audience: BannerAudience.ALL, targetType: null });

    const [result] = await enrichOne();

    expect((result as never as { targetType: string }).targetType).toBe(BannerTarget.BOOK);
  });

  it('v2 maqsadi v1 ni almashtiradi', async () => {
    metas.set(BANNER, {
      bannerId: BANNER,
      audience: BannerAudience.ALL,
      targetType: BannerV2Target.REWARDS,
    });

    const [result] = await enrichOne();

    expect((result as never as { targetType: string }).targetType).toBe(BannerV2Target.REWARDS);
  });

  // Ikkala holat ham meta saqlangandan KEYIN yuzaga keladi (admin
  // bannerni yoki tarifni tahrirlaydi), shuning uchun yozishdagi
  // tekshiruv yetarli emas — o'lik havola qolib ketardi.
  describe('eskirgan maqsad', () => {
    it('BOOK_LISTEN banner kitobdan uzilsa v1 maqsadiga qaytadi', async () => {
      metas.set(BANNER, {
        bannerId: BANNER,
        audience: BannerAudience.ALL,
        targetType: BannerV2Target.BOOK_LISTEN,
      });

      const [result] = await service.enrich([banner({ targetType: BannerTarget.URL })]);

      expect((result as never as { targetType: string }).targetType).toBe(BannerTarget.URL);
    });

    it('PLAN maqsadi tarif nofaol bo‘lsa tashlanadi', async () => {
      metas.set(BANNER, {
        bannerId: BANNER,
        audience: BannerAudience.ALL,
        targetType: BannerV2Target.PLAN,
        targetPlanId: PLAN,
      });
      planRepo.find.mockResolvedValue([]);

      const [result] = await enrichOne();

      expect(result).toMatchObject({ targetType: BannerTarget.BOOK, targetPlanId: null });
    });

    it('tariflar faqat faol holatda so‘raladi', async () => {
      metas.set(BANNER, {
        bannerId: BANNER,
        audience: BannerAudience.ALL,
        targetType: BannerV2Target.PLAN,
        targetPlanId: PLAN,
      });

      await enrichOne();

      expect(planRepo.find.mock.calls[0][0].where).toMatchObject({ isActive: true });
    });
  });

  // Meta'si bor va yo'q bannerlar bitta javobda yonma-yon keladi —
  // shakli har xil bo'lsa, qat'iy dekodlaydigan mobil model yiqilardi.
  describe('javob shakli', () => {
    const PUBLIC_KEYS = [
      'variant',
      'eyebrow',
      'ctaLabel',
      'backgroundColor',
      'audience',
      'targetPlanId',
      'targetType',
    ];

    it('meta bor va yo‘q bannerlarda bir xil kalitlar', async () => {
      const without = banner({ id: 'other' });
      metas.set(BANNER, { bannerId: BANNER, audience: BannerAudience.ALL, variant: 'IMAGE' });

      const [withMeta, withoutMeta] = await service.enrich([banner(), without]);

      for (const key of PUBLIC_KEYS) {
        expect(withMeta).toHaveProperty(key);
        expect(withoutMeta).toHaveProperty(key);
      }
    });

    // `autoTitle`/`titleTemplate` — faqat admin maydoni.
    it('admin maydonlari ommaviy javobga tushmaydi', async () => {
      metas.set(BANNER, {
        bannerId: BANNER,
        audience: BannerAudience.ALL,
        autoTitle: true,
        titleTemplate: { uz: '{percent}%' },
        targetPlanId: PLAN,
      });

      const [result] = await enrichOne();

      expect(result).not.toHaveProperty('autoTitle');
      expect(result).not.toHaveProperty('titleTemplate');
    });
  });

  describe('autoTitle', () => {
    const promo = (over: Record<string, unknown> = {}) => {
      metas.set(BANNER, {
        bannerId: BANNER,
        audience: BannerAudience.ALL,
        autoTitle: true,
        targetPlanId: PLAN,
        titleTemplate: null,
        ...over,
      });
    };

    // Narx o'zgarganda banner eskirmasin.
    it('sarlavha chegirma foizidan hosil bo‘ladi', async () => {
      promo();

      const [result] = await enrichOne();

      expect(result.title.uz).toBe('20% tejang');
      expect(result.title.ru).toBe(DEFAULT_TITLE_TEMPLATE.ru?.replace('{percent}', '20'));
    });

    it('admin shabloni ustun turadi', async () => {
      promo({ titleTemplate: { uz: 'Atigi {percent}%' } });

      const [result] = await enrichOne();

      expect(result.title.uz).toBe('Atigi 20%');
    });

    // "0% tejang" degan yozuvdan ko'ra qo'lda yozilgani yaxshiroq.
    it('chegirma yo‘q bo‘lsa qo‘lda yozilgan sarlavha qoladi', async () => {
      promo();
      planRepo.find.mockResolvedValue([{ id: PLAN, discountPercent: null }]);

      const [result] = await enrichOne();

      expect(result.title.uz).toBe('Qo‘lda yozilgan');
    });

    it('autoTitle o‘chiq bo‘lsa tarif so‘ralmaydi', async () => {
      metas.set(BANNER, { bannerId: BANNER, audience: BannerAudience.ALL, autoTitle: false });

      await enrichOne();

      expect(planRepo.find).not.toHaveBeenCalled();
    });
  });

  it("bo'sh ro'yxatda so'rov yo'q", async () => {
    await service.enrich([]);

    expect(metaService.findMany).not.toHaveBeenCalled();
  });
});
