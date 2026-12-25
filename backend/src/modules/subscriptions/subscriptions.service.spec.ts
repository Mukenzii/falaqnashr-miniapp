import { DataSource, Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { PaymentProvider } from '@modules/payment/payment-provider.interface';
import { StorageService } from '@storage';
import { SettingsService } from '@modules/settings/settings.service';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { SubscriptionPlan } from './subscription-plan.entity';
import { SubscriptionTier } from './subscription-tier.enum';
import { UserSubscription } from './user-subscription.entity';
import { SubscriptionStatus } from './subscription-status.enum';
import { SubscriptionSource } from './subscription-source.enum';
import { SubscriptionsService, resolveFormats } from './subscriptions.service';
import { BadRequestException, ConflictException } from '@nestjs/common';

/** Promokod xizmati — bu testlarda ishlatilmaydi (chegirmasiz oqim). */
/**
 * `subscribe` buyurtmani tranzaksiyada yozadi (promokod band qilish
 * bilan bitta commit) — mock `manager` repo mock'lariga yo'naltiradi.
 */
const txDataSource = (save: (row: unknown) => unknown) =>
  ({
    transaction: async (cb: (m: unknown) => unknown) =>
      cb({
        create: (_entity: unknown, row: unknown) => row,
        save,
        // Kirish narxi uchun foydalanuvchi topilmaydi — asosiy narx.
        getRepository: () => ({ findOne: async () => null, count: async () => 0 }),
      }),
  }) as unknown as DataSource;

const promoStub = () =>
  ({
    reserve: jest.fn(),
    markPaid: jest.fn(),
    markFailed: jest.fn(),
    markRefunded: jest.fn(),
  }) as never;

/** BullMQ navbati — obuna yong'oqi ishi (§6) shu yerga qo'yiladi. */
const queueStub = { add: jest.fn() } as never;

describe('resolveFormats — eski yozuvlar uchun orqaga moslik', () => {
  it("null bo'lsa ikkala format", () => {
    expect(resolveFormats(null).sort()).toEqual([BookFormat.AUDIO, BookFormat.EBOOK]);
  });

  it("bo'sh massiv bo'lsa ham ikkala format", () => {
    expect(resolveFormats([]).sort()).toEqual([BookFormat.AUDIO, BookFormat.EBOOK]);
  });

  it("berilgan bo'lsa o'zi qaytadi", () => {
    expect(resolveFormats([BookFormat.AUDIO])).toEqual([BookFormat.AUDIO]);
  });
});

describe('SubscriptionsService — format mantiqi', () => {
  const find = jest.fn();
  const subRepo = { find } as unknown as Repository<UserSubscription>;
  const service = new SubscriptionsService(
    {} as Repository<SubscriptionPlan>,
    subRepo,
    {} as PaymentProvider,
    {} as DataSource,
    { get: () => [] } as unknown as ConfigService,
    {} as StorageService,
    { get: async () => null } as unknown as SettingsService,
    queueStub,
    promoStub(),
  );

  const future = () => new Date(Date.now() + 10 * 86_400_000);

  beforeEach(() => jest.resetAllMocks());

  describe('getActiveFormats', () => {
    it('bir nechta obuna formatlari birlashtiriladi', async () => {
      find.mockResolvedValue([
        { formats: [BookFormat.AUDIO], expiresAt: future() },
        { formats: [BookFormat.EBOOK], expiresAt: future() },
      ]);

      expect((await service.getActiveFormats('u1')).sort()).toEqual([
        BookFormat.AUDIO,
        BookFormat.EBOOK,
      ]);
    });

    it('takrorlanmaydi', async () => {
      find.mockResolvedValue([
        { formats: [BookFormat.AUDIO], expiresAt: future() },
        { formats: [BookFormat.AUDIO], expiresAt: future() },
      ]);

      expect(await service.getActiveFormats('u1')).toEqual([BookFormat.AUDIO]);
    });

    it('eski yozuv (formats=null) ikkala formatni beradi', async () => {
      find.mockResolvedValue([{ formats: null, expiresAt: future() }]);

      expect((await service.getActiveFormats('u1')).sort()).toEqual([
        BookFormat.AUDIO,
        BookFormat.EBOOK,
      ]);
    });

    it("faol obuna yo'q — bo'sh", async () => {
      find.mockResolvedValue([]);
      expect(await service.getActiveFormats('u1')).toEqual([]);
    });
  });

  describe('getActiveExpiryForFormat', () => {
    it('formatni qamraydigan obunalardan eng kechini beradi', async () => {
      const yaqin = new Date(Date.now() + 5 * 86_400_000);
      const uzoq = new Date(Date.now() + 40 * 86_400_000);
      find.mockResolvedValue([
        { formats: [BookFormat.AUDIO], expiresAt: yaqin },
        { formats: [BookFormat.AUDIO, BookFormat.EBOOK], expiresAt: uzoq },
      ]);

      expect(await service.getActiveExpiryForFormat('u1', BookFormat.AUDIO)).toBe(uzoq);
    });

    it('format qamralmasa null', async () => {
      find.mockResolvedValue([{ formats: [BookFormat.AUDIO], expiresAt: future() }]);

      expect(await service.getActiveExpiryForFormat('u1', BookFormat.EBOOK)).toBeNull();
    });

    it('eski yozuv (null) har qanday formatni qamraydi', async () => {
      const expiresAt = future();
      find.mockResolvedValue([{ formats: null, expiresAt }]);

      expect(await service.getActiveExpiryForFormat('u1', BookFormat.EBOOK)).toBe(expiresAt);
    });
  });

  describe('setIcon', () => {
    it('rasmni almashtiradi va iconUrl ga yozadi', async () => {
      const plan = { id: 'p1', iconUrl: 'https://r2/eski.webp' } as SubscriptionPlan;
      const replaceImage = jest.fn().mockResolvedValue('https://r2/yangi.webp');
      const save = jest.fn(async (x) => x);
      const svc = new SubscriptionsService(
        {
          findOne: jest.fn().mockResolvedValue(plan),
          save,
        } as unknown as Repository<SubscriptionPlan>,
        subRepo,
        {} as PaymentProvider,
        {} as DataSource,
        { get: () => [] } as unknown as ConfigService,
        { replaceImage } as unknown as StorageService,
        { get: async () => null } as unknown as SettingsService,
        queueStub,
        promoStub(),
      );
      const file = { originalname: 'icon.png' } as Express.Multer.File;

      const result = await svc.setIcon('p1', file);

      expect(replaceImage).toHaveBeenCalledWith({
        folder: 'subscription-plans',
        file,
        previousUrl: 'https://r2/eski.webp',
      });
      expect(result.iconUrl).toBe('https://r2/yangi.webp');
      expect(save).toHaveBeenCalled();
    });
  });

  describe('chegirma foizi (discountPercent)', () => {
    /** Entity hook'ini to'g'ridan chaqirib tekshiramiz. */
    const percentFor = (price: number, oldPrice: number | null): number | null => {
      const plan = new SubscriptionPlan();
      plan.price = price;
      plan.oldPrice = oldPrice;
      plan.computeDiscountPercent();
      return plan.discountPercent;
    };

    it('oldPrice berilmasa null', () => {
      expect(percentFor(249999, null)).toBeNull();
    });

    it("haqiqiy tariflar uchun to'g'ri foiz", () => {
      expect(percentFor(249999, 359988)).toBe(31); // Silver 12 oy
      expect(percentFor(299999, 419988)).toBe(29); // Gold 12 oy
      expect(percentFor(69999, 89997)).toBe(22); // Silver 3 oy
      expect(percentFor(99999, 104997)).toBe(5); // Gold 3 oy
    });

    it("oldPrice price dan kichik yoki teng bo'lsa null (chegirma emas)", () => {
      expect(percentFor(100000, 100000)).toBeNull();
      expect(percentFor(100000, 90000)).toBeNull();
    });
  });

  describe('oldPrice validatsiyasi', () => {
    const planRepo = {
      findOne: jest.fn(),
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => x),
    } as unknown as Repository<SubscriptionPlan>;
    const svc = new SubscriptionsService(
      planRepo,
      subRepo,
      {} as PaymentProvider,
      {} as DataSource,
      { get: () => [] } as unknown as ConfigService,
      {} as StorageService,
      { get: async () => null } as unknown as SettingsService,
      queueStub,
      promoStub(),
    );

    // Tashqi `resetAllMocks` implementatsiyalarni ham o'chiradi — qayta tiklaymiz.
    beforeEach(() => {
      (planRepo.create as jest.Mock).mockImplementation((x) => x);
      (planRepo.save as jest.Mock).mockImplementation(async (x) => x);
    });

    it("yaratishda oldPrice <= price bo'lsa rad etiladi", async () => {
      await expect(svc.create({ price: 100000, oldPrice: 90000 })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it("yaratishda oldPrice > price bo'lsa o'tadi", async () => {
      await expect(svc.create({ price: 100000, oldPrice: 150000 })).resolves.toBeDefined();
    });

    it('oldPrice berilmasa tekshirilmaydi', async () => {
      await expect(svc.create({ price: 100000 })).resolves.toBeDefined();
    });

    it('yangilashda faqat oldPrice yuborilsa mavjud price bilan solishtiriladi', async () => {
      (planRepo.findOne as jest.Mock).mockResolvedValue({
        id: 'p1',
        price: 100000,
        oldPrice: null,
      });

      await expect(svc.update('p1', { oldPrice: 90000 })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('v2 maydonlari yangilashda qayta tekshiriladi', () => {
    const planRepo = {
      findOne: jest.fn(),
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => x),
    } as unknown as Repository<SubscriptionPlan>;
    const svc = new SubscriptionsService(
      planRepo,
      subRepo,
      {} as PaymentProvider,
      {} as DataSource,
      { get: () => [] } as unknown as ConfigService,
      {} as StorageService,
      { get: async () => null } as unknown as SettingsService,
      queueStub,
      promoStub(),
    );

    /**
     * `findOne` ikki xil maqsadda chaqiriladi: tarifni id bo'yicha olish va
     * band qilingan `tier + periodMonths` ni izlash. Chaqiruv tartibiga
     * tayanmaymiz — so'rovning o'ziga qaraymiz, shunda tekshiruvlardan biri
     * erta chiqib ketsa ham mock buzilmaydi.
     */
    const stored = (plan: any, clash: any = null) => {
      (planRepo.create as jest.Mock).mockImplementation((x) => x);
      (planRepo.save as jest.Mock).mockImplementation(async (x) => x);
      (planRepo.findOne as jest.Mock).mockImplementation(async (options: any) =>
        options?.where?.tier ? clash : plan,
      );
    };

    const goldYearly = {
      id: 'p1',
      price: 299999,
      oldPrice: null,
      tier: SubscriptionTier.GOLD,
      periodMonths: 12,
      periodDays: 365,
      formats: [BookFormat.EBOOK, BookFormat.AUDIO],
      isActive: true,
    };

    it('formats dan AUDIO olib tashlansa, saqlangan GOLD tier rad etiladi', async () => {
      // v2 endpoint chetlab o'tilmasin: aks holda kartada "Gold" yozilgan,
      // lekin audio ochmaydigan tarif qolardi.
      stored(goldYearly);

      await expect(svc.update('p1', { formats: [BookFormat.EBOOK] })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('periodDays chegaradan chiqsa, saqlangan periodMonths rad etiladi', async () => {
      stored(goldYearly);

      await expect(svc.update('p1', { periodDays: 30 })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('v2 maydonlari saqlanmagan tarif tekshirilmaydi', async () => {
      stored({ ...goldYearly, tier: null, periodMonths: null });

      await expect(svc.update('p1', { formats: [BookFormat.EBOOK] })).resolves.toBeDefined();
    });

    it("bir xil tier + periodMonths da boshqa faol tarif bo'lsa 409", async () => {
      stored(goldYearly, { id: 'p2' });

      await expect(svc.update('p1', { isActive: true })).rejects.toBeInstanceOf(ConflictException);
    });

    it("tarif faol bo'lmasa band qilish tekshirilmaydi", async () => {
      stored({ ...goldYearly, isActive: false }, { id: 'p2' });

      await expect(svc.update('p1', { price: 199999 })).resolves.toBeDefined();
    });
  });
});

describe('SubscriptionsService — listMine (§3.31: plan embed va source)', () => {
  const subFind = jest.fn();
  const planFind = jest.fn();
  let service: SubscriptionsService;

  const plan = (over: Partial<SubscriptionPlan> = {}): SubscriptionPlan =>
    ({
      id: 'p-gold',
      name: { uz: 'Gold', ru: 'Gold' },
      tier: SubscriptionTier.GOLD,
      periodMonths: 12,
      price: 419988,
      ...over,
    }) as SubscriptionPlan;

  const sub = (over: Partial<UserSubscription> = {}): UserSubscription =>
    ({
      id: 's-1',
      userId: 'u1',
      planId: 'p-gold',
      status: SubscriptionStatus.ACTIVE,
      startsAt: new Date('2026-01-01T00:00:00Z'),
      expiresAt: new Date('2027-01-01T00:00:00Z'),
      createdAt: new Date('2026-01-01T00:00:00Z'),
      autoRenew: false,
      formats: [BookFormat.AUDIO, BookFormat.EBOOK],
      source: SubscriptionSource.PAYMENT,
      ...over,
    }) as UserSubscription;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new SubscriptionsService(
      { find: planFind } as unknown as Repository<SubscriptionPlan>,
      { find: subFind } as unknown as Repository<UserSubscription>,
      {} as PaymentProvider,
      {} as DataSource,
      // testPhones bo'sh — dummy obuna shoxi ishga tushmaydi.
      { get: () => [] } as unknown as ConfigService,
      {} as StorageService,
      { get: async () => null } as unknown as SettingsService,
      queueStub,
      promoStub(),
    );
  });

  it('tarif embed qilinadi (id, tier, name, periodMonths)', async () => {
    subFind.mockResolvedValue([sub()]);
    planFind.mockResolvedValue([plan()]);

    const [dto] = await service.listMine('u1');

    expect(dto.planId).toBe('p-gold');
    expect(dto.plan).toEqual({
      id: 'p-gold',
      tier: SubscriptionTier.GOLD,
      name: { uz: 'Gold', ru: 'Gold' },
      periodMonths: 12,
    });
    // Narx embed'da yo'q: tarif tahrirlansa, to'langan summa bilan chalkashadi.
    expect(dto.plan).not.toHaveProperty('price');
  });

  it("javob massiv bo'lib qoladi va shartnoma maydonlari bor", async () => {
    subFind.mockResolvedValue([sub()]);
    planFind.mockResolvedValue([plan()]);

    const result = await service.listMine('u1');

    expect(Array.isArray(result)).toBe(true);
    expect(result[0]).toMatchObject({
      id: 's-1',
      status: SubscriptionStatus.ACTIVE,
      formats: [BookFormat.AUDIO, BookFormat.EBOOK],
      source: SubscriptionSource.PAYMENT,
    });
    // `createdAt` ilovaga kerak (§3.31) — oldin DTO'da yo'q edi.
    expect(result[0].createdAt).toEqual(new Date('2026-01-01T00:00:00Z'));
  });

  it("tarif topilmasa planId ham null (o'chirilgan tarif)", async () => {
    subFind.mockResolvedValue([sub()]);
    planFind.mockResolvedValue([]);

    const [dto] = await service.listMine('u1');

    expect(dto.planId).toBeNull();
    expect(dto.plan).toBeNull();
  });

  it("tariflar bitta so'rovda o'qiladi (N+1 yo'q)", async () => {
    subFind.mockResolvedValue([
      sub({ id: 's-1', planId: 'p-gold' }),
      sub({ id: 's-2', planId: 'p-gold' }),
      sub({ id: 's-3', planId: 'p-silver' }),
    ]);
    planFind.mockResolvedValue([plan(), plan({ id: 'p-silver', tier: SubscriptionTier.SILVER })]);

    const result = await service.listMine('u1');

    expect(planFind).toHaveBeenCalledTimes(1);
    // Takrorlangan planId ikki marta so'ralmaydi.
    expect(planFind.mock.calls[0][0].where.id._value).toEqual(['p-gold', 'p-silver']);
    expect(result.map((r) => r.plan?.tier)).toEqual([
      SubscriptionTier.GOLD,
      SubscriptionTier.GOLD,
      SubscriptionTier.SILVER,
    ]);
  });

  it("obuna yo'q bo'lsa tariflar umuman so'ralmaydi", async () => {
    subFind.mockResolvedValue([]);

    expect(await service.listMine('u1')).toEqual([]);
    expect(planFind).not.toHaveBeenCalled();
  });

  it("source yo'q eski yozuv PAYMENT deb o'qiladi", async () => {
    subFind.mockResolvedValue([sub({ source: undefined as never })]);
    planFind.mockResolvedValue([plan()]);

    expect((await service.listMine('u1'))[0].source).toBe(SubscriptionSource.PAYMENT);
  });
});

describe('SubscriptionsService — obuna manbasi (source)', () => {
  const planFindOne = jest.fn();
  const subFindOne = jest.fn();
  const subSave = jest.fn();
  let service: SubscriptionsService;

  const activePlan = {
    id: 'p-gold',
    isActive: true,
    price: 419988,
    periodDays: 365,
    formats: [BookFormat.AUDIO, BookFormat.EBOOK],
    name: { uz: 'Gold' },
    tier: SubscriptionTier.GOLD,
    periodMonths: 12,
  } as SubscriptionPlan;

  beforeEach(() => {
    jest.resetAllMocks();
    planFindOne.mockResolvedValue(activePlan);
    subFindOne.mockResolvedValue(null);
    subSave.mockImplementation(async (row: UserSubscription) => row);
    service = new SubscriptionsService(
      { findOne: planFindOne } as unknown as Repository<SubscriptionPlan>,
      {
        findOne: subFindOne,
        create: (row: Partial<UserSubscription>) => row,
        save: subSave,
        // `subscribe` endi faol obunalarni o'qiydi (Q11 himoyasi).
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<UserSubscription>,
      {} as PaymentProvider,
      txDataSource(subSave),
      { get: () => [] } as unknown as ConfigService,
      {} as StorageService,
      { get: async () => null } as unknown as SettingsService,
      queueStub,
      promoStub(),
    );
  });

  it("admin sovg'asi REWARD bo'ladi (enumda ADMIN_GRANT yo'q)", async () => {
    const dto = await service.grantSubscription('u1', 'p-gold');

    expect(dto.source).toBe(SubscriptionSource.REWARD);
    expect(subSave.mock.calls[0][0].source).toBe(SubscriptionSource.REWARD);
  });

  it("admin sovg'asi javobida ham tarif embed qilinadi", async () => {
    const dto = await service.grantSubscription('u1', 'p-gold');

    expect(dto.plan).toEqual({
      id: 'p-gold',
      tier: SubscriptionTier.GOLD,
      name: { uz: 'Gold' },
      periodMonths: 12,
    });
  });

  it("to'lov yo'li bilan boshlangan obuna PAYMENT bo'ladi", async () => {
    const dto = await service.subscribe('u1', { planId: 'p-gold' });

    expect(dto.source).toBe(SubscriptionSource.PAYMENT);
    expect(dto.status).toBe(SubscriptionStatus.PENDING);
  });
});

describe("SubscriptionsService.confirm — o'chirilgan tarif", () => {
  const planFindOne = jest.fn();
  const managerFindOne = jest.fn();
  let service: SubscriptionsService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new SubscriptionsService(
      { findOne: planFindOne } as unknown as Repository<SubscriptionPlan>,
      {} as Repository<UserSubscription>,
      {} as PaymentProvider,
      {
        transaction: (run: (m: unknown) => unknown) => run({ findOne: managerFindOne }),
      } as unknown as DataSource,
      { get: () => [] } as unknown as ConfigService,
      {} as StorageService,
      { get: async () => null } as unknown as SettingsService,
      queueStub,
      promoStub(),
    );
  });

  // Regressiya: tarifni erta qaytishdan yuqoriga ko'tarish `findById` ni
  // majburiy qilib qo'ygan edi — tarif o'chirilgan bo'lsa 404 chiqardi.
  it('allaqachon faol obuna tarifi topilmasa ham qaytadi (404 emas)', async () => {
    managerFindOne.mockResolvedValue({
      id: 's-1',
      planId: 'p-yo-q',
      status: SubscriptionStatus.ACTIVE,
      createdAt: new Date(),
      formats: [BookFormat.EBOOK],
      source: SubscriptionSource.PAYMENT,
    });
    planFindOne.mockResolvedValue(null);

    const dto = await service.confirm('u1', 's-1');

    expect(dto.status).toBe(SubscriptionStatus.ACTIVE);
    expect(dto.planId).toBeNull();
    expect(dto.plan).toBeNull();
  });
});

describe("SubscriptionsService — o'chirilgan tarif obunada saqlanadi", () => {
  const subFind = jest.fn();
  const planFind = jest.fn();
  let service: SubscriptionsService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new SubscriptionsService(
      { find: planFind } as unknown as Repository<SubscriptionPlan>,
      { find: subFind } as unknown as Repository<UserSubscription>,
      {} as PaymentProvider,
      {} as DataSource,
      { get: () => [] } as unknown as ConfigService,
      {} as StorageService,
      { get: async () => null } as unknown as SettingsService,
      queueStub,
      promoStub(),
    );
  });

  // Admin tarifni katalogdan olib tashlaganda pulini to'lagan faol obunachi
  // kartada tarif nomini yo'qotmasin.
  it('soft-delete qilingan tarif ham embed qilinadi (withDeleted)', async () => {
    subFind.mockResolvedValue([
      {
        id: 's-1',
        planId: 'p-eski',
        status: SubscriptionStatus.ACTIVE,
        createdAt: new Date(),
        formats: [BookFormat.EBOOK],
        source: SubscriptionSource.PAYMENT,
      } as UserSubscription,
    ]);
    planFind.mockResolvedValue([
      {
        id: 'p-eski',
        name: { uz: 'Eski Silver' },
        tier: null,
        periodMonths: 1,
      } as SubscriptionPlan,
    ]);

    const [dto] = await service.listMine('u1');

    expect(planFind.mock.calls[0][0].withDeleted).toBe(true);
    expect(dto.planId).toBe('p-eski');
    expect(dto.plan?.name).toEqual({ uz: 'Eski Silver' });
  });
});

describe('SubscriptionsService.deactivateByProvider — poyga invarianti', () => {
  const managerFindOne = jest.fn();
  const managerSave = jest.fn();
  let service: SubscriptionsService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new SubscriptionsService(
      {} as Repository<SubscriptionPlan>,
      {} as Repository<UserSubscription>,
      {} as PaymentProvider,
      {
        transaction: (run: (m: unknown) => unknown) =>
          run({ findOne: managerFindOne, save: managerSave }),
      } as unknown as DataSource,
      { get: () => [] } as unknown as ConfigService,
      {} as StorageService,
      { get: async () => null } as unknown as SettingsService,
      queueStub,
      promoStub(),
    );
  });

  /**
   * `PerformTransaction` endi `COMPLETED` ni commit qilgandan keyin
   * faollashtiradi, shuning uchun bekor qilish faollashtirish bilan poygaga
   * tushadi. Agar bu metod `PENDING` buyurtmaga tegmasa, bekor qilish o'tib
   * ketar va keyin faollashtirish yakunlanib, pul qaytarilganidan keyin ham
   * obuna ochiq qolardi.
   */
  it("PENDING obunani ham terminal holatga o'tkazadi", async () => {
    managerFindOne.mockResolvedValue({
      id: 's-1',
      status: SubscriptionStatus.PENDING,
      expiresAt: null,
    } as UserSubscription);

    await service.deactivateByProvider('s-1');

    const saved = managerSave.mock.calls[0][0] as UserSubscription;
    expect(saved.status).toBe(SubscriptionStatus.CANCELLED);
    expect(saved.expiresAt).toBeInstanceOf(Date);
  });

  it('allaqachon bekor qilingan obunaga tegilmaydi (idempotent)', async () => {
    managerFindOne.mockResolvedValue({
      id: 's-1',
      status: SubscriptionStatus.CANCELLED,
    } as UserSubscription);

    await service.deactivateByProvider('s-1');

    expect(managerSave).not.toHaveBeenCalled();
  });
});

describe('SubscriptionsService — daraja sozlamasi keshi', () => {
  const makeService = (get: jest.Mock) =>
    new SubscriptionsService(
      {
        find: jest.fn().mockResolvedValue([]),
      } as unknown as Repository<SubscriptionPlan>,
      {} as Repository<UserSubscription>,
      {} as PaymentProvider,
      {} as DataSource,
      { get: () => [] } as unknown as ConfigService,
      {} as StorageService,
      { get } as unknown as SettingsService,
      queueStub,
      promoStub(),
    );

  /**
   * `SettingsService.get` keshlanmagan — har chaqiruvda bazaga
   * boradi. Ommaviy endpointda bu qo'shimcha so'rov bo'lardi.
   */
  it('takroriy chaqiruvda sozlama bir marta o‘qiladi', async () => {
    const get = jest.fn().mockResolvedValue(null);
    const service = makeService(get);

    await service.listActivePlans();
    await service.listActivePlans();
    await service.listActivePlans();

    expect(get).toHaveBeenCalledTimes(1);
  });

  it('sozlama kaliti — `subscription`', async () => {
    const get = jest.fn().mockResolvedValue(null);
    await makeService(get).listActivePlans();

    expect(get).toHaveBeenCalledWith('subscription');
  });
});

describe('SubscriptionsService — obuna yong‘oqi navbati (§6)', () => {
  const managerFindOne = jest.fn();
  const managerSave = jest.fn();
  const queueAdd = jest.fn();
  let service: SubscriptionsService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new SubscriptionsService(
      {} as Repository<SubscriptionPlan>,
      {} as Repository<UserSubscription>,
      {} as PaymentProvider,
      {
        transaction: (run: (m: unknown) => unknown) =>
          run({ findOne: managerFindOne, save: managerSave }),
      } as unknown as DataSource,
      { get: () => [] } as unknown as ConfigService,
      {} as StorageService,
      { get: async () => null } as unknown as SettingsService,
      { add: queueAdd } as never,
      promoStub(),
    );
    // `getPlanForFulfillment` tarifni o'z repozitoriysidan oladi.
    jest
      .spyOn(service as never as { getPlanForFulfillment: () => unknown }, 'getPlanForFulfillment')
      .mockResolvedValue({
        id: 'p-1',
        price: 30000,
        periodDays: 30,
        formats: [BookFormat.EBOOK],
      } as SubscriptionPlan as never);
  });

  it('faollashtirishdan keyin ish navbatga tushadi', async () => {
    managerFindOne.mockImplementation(async (_e: unknown, opts: any) =>
      opts?.lock
        ? ({
            id: 's-1',
            userId: 'u-1',
            planId: 'p-1',
            status: SubscriptionStatus.PENDING,
          } as UserSubscription)
        : null,
    );

    await service.activateByProvider('s-1', 'txn-1');

    // `jobId` obuna id'si bo'yicha — takroriy webhook ikkinchi
    // ishni yasamaydi.
    expect(queueAdd).toHaveBeenCalledTimes(1);
    expect(queueAdd.mock.calls[0][1]).toEqual({ userId: 'u-1', subscriptionId: 's-1' });
    const jobId = queueAdd.mock.calls[0][2].jobId as string;
    expect(jobId).toContain('s-1');
    // BullMQ `jobId` da `:` ni qabul qilmaydi ("Custom Id cannot
    // contain :"). Avval shunday edi va **butun mukofot** jimgina
    // yo'qolardi: xato yutiladi, mock'li test esa ko'rmaydi.
    expect(jobId).not.toContain(':');
  });

  it("`confirm` to'lov bo'lmasa yong'oq bermaydi (sovrin/trial obunasi)", async () => {
    // Eng xavfli hol: `createReward` obunani darhol ACTIVE qiladi.
    // Shunday obunada `confirm` chaqirilsa, pul to'lanmagan bo'lsa
    // ham 100 yong'oq berilardi.
    managerFindOne.mockResolvedValue({
      id: 's-sovrin',
      userId: 'u-1',
      planId: 'p-1',
      status: SubscriptionStatus.ACTIVE,
      source: SubscriptionSource.REWARD,
    } as UserSubscription);
    jest
      .spyOn(service as never as { findPlanOrNull: () => unknown }, 'findPlanOrNull')
      .mockResolvedValue(null as never);

    await service.confirm('u-1', 's-sovrin');

    expect(queueAdd).not.toHaveBeenCalled();
  });

  it("tiklash yo'li faqat to'langan obunaga yong'oq qo'yadi", async () => {
    const subFindOne = jest.fn().mockResolvedValue({
      id: 's-1',
      userId: 'u-1',
      status: SubscriptionStatus.ACTIVE,
      source: SubscriptionSource.PAYMENT,
    } as UserSubscription);
    const paid = new SubscriptionsService(
      {} as Repository<SubscriptionPlan>,
      { findOne: subFindOne } as unknown as Repository<UserSubscription>,
      {} as PaymentProvider,
      {} as DataSource,
      { get: () => [] } as unknown as ConfigService,
      {} as StorageService,
      { get: async () => null } as unknown as SettingsService,
      { add: queueAdd } as never,
      promoStub(),
    );

    await paid.ensureSubscriptionAcorns('u-1', 's-1');
    expect(queueAdd).toHaveBeenCalledTimes(1);

    // Sovrin obunasi — qo'yilmaydi.
    subFindOne.mockResolvedValue({
      id: 's-2',
      userId: 'u-1',
      status: SubscriptionStatus.ACTIVE,
      source: SubscriptionSource.REWARD,
    } as UserSubscription);
    await paid.ensureSubscriptionAcorns('u-1', 's-2');
    expect(queueAdd).toHaveBeenCalledTimes(1);
  });

  it('navbat ishi qayta urinadi va yiqilganda saqlanmaydi', async () => {
    managerFindOne.mockImplementation(async (_e: unknown, opts: any) =>
      opts?.lock
        ? ({
            id: 's-1',
            userId: 'u-1',
            planId: 'p-1',
            status: SubscriptionStatus.PENDING,
          } as UserSubscription)
        : null,
    );

    await service.activateByProvider('s-1', 'txn-1');

    // Standart `attempts: 1` bitta o'tkinchi xatoda mukofotni
    // abadiy yo'qotardi; yiqilgan ish esa `jobId` ni egallab
    // turib, keyingi `add` ni jimgina bloklardi.
    const opts = queueAdd.mock.calls[0][2];
    expect(opts.attempts).toBeGreaterThan(1);
    expect(opts.backoff).toBeDefined();
    expect(opts.removeOnFail).toBe(true);
  });

  it('allaqachon faol obunada ish qo‘yilmaydi', async () => {
    managerFindOne.mockResolvedValue({
      id: 's-1',
      userId: 'u-1',
      status: SubscriptionStatus.ACTIVE,
    } as UserSubscription);

    await service.activateByProvider('s-1', 'txn-1');

    expect(queueAdd).not.toHaveBeenCalled();
  });

  it('navbat yiqilsa faollashtirish bekor qilinmaydi', async () => {
    // Foydalanuvchi pul to'lagan: yong'oq bermaslik obunani
    // bermaslikdan afzal.
    queueAdd.mockRejectedValue(new Error('redis yo‘q'));
    managerFindOne.mockImplementation(async (_e: unknown, opts: any) =>
      opts?.lock
        ? ({
            id: 's-1',
            userId: 'u-1',
            planId: 'p-1',
            status: SubscriptionStatus.PENDING,
          } as UserSubscription)
        : null,
    );

    await expect(service.activateByProvider('s-1', 'txn-1')).resolves.toBeUndefined();
    expect(managerSave).toHaveBeenCalled();
  });
});
