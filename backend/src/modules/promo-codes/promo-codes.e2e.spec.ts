import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { Book } from '@modules/catalog/books/book.entity';
import { Purchase } from '@modules/purchase/purchase.entity';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { User } from '@modules/users/entities/user.entity';
import { PaginationDto } from '@common/dto';
import { PromoCode } from './promo-code.entity';
import { PromoRedemption } from './promo-redemption.entity';
import { PromoCodesService } from './promo-codes.service';
import {
  PromoAppliesTo,
  PromoRedemptionKind,
  PromoRedemptionStatus,
  PromoSource,
  PromoStatus,
  PromoType,
} from './promo-code.enum';
import { CreatePromoCodeDto } from './dto/promo-code.dto';

loadEnv();

/**
 * Promokodlar — haqiqiy bazada.
 *
 * Nega mock yetmaydi: kod unikalligi **partial** indeksga
 * (`WHERE deleted_at IS NULL`), `redemptionsCount` esa
 * `promo_redemptions` ustidagi agregatga tayanadi. Ommaviy
 * generatsiya bitta tranzaksiyada 1000 kod yozadi va har biri
 * bazada ham noyob bo'lishi kerak — mock'da bu qoidalarning
 * birortasi ham sinalmasdi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USERS = {
  main: '00000000-0000-4000-8000-00000013b001',
  other: '00000000-0000-4000-8000-00000013b002',
  payer: '00000000-0000-4000-8000-00000013b003',
};
const IDS = Object.values(USERS);

/** Test o'zi yaratadigan tariflar (oxirida o'chiriladi). */
const PLANS = {
  gold: '00000000-0000-4000-8000-00000013b0a1',
  silver: '00000000-0000-4000-8000-00000013b0a2',
};

const CODE_PREFIX = 'ZZTEST';

describe('Promokodlar (baza bilan)', () => {
  let dataSource: DataSource;
  let service: PromoCodesService;
  let available = true;

  const audit = { record: jest.fn() };

  /** Generatsiya uchun: `code` yuborilmaydi (server yaratadi). */
  const generateBase = {
    type: PromoType.PERCENT,
    value: 10,
    appliesTo: PromoAppliesTo.SUBSCRIPTION,
  };

  const base: CreatePromoCodeDto = { ...generateBase, code: `${CODE_PREFIX}10` };

  beforeAll(async () => {
    if (process.env.ALLOW_DB_SPEC !== '1' || process.env.NODE_ENV === 'production') {
      available = false;
      return;
    }

    dataSource = new DataSource({
      type: 'postgres',
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT ?? 5432),
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      entities: ['src/**/*.entity.ts'],
      synchronize: false,
    });

    try {
      await dataSource.initialize();
    } catch (error) {
      console.error('Bazaga ulanib bo‘lmadi — test o‘tkazib yuborildi:', error);
      available = false;
      return;
    }

    for (const [index, id] of IDS.entries()) {
      await dataSource.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
         VALUES ($1, $2, $3, 'USER', true, now(), now())
         ON CONFLICT (id) DO NOTHING`,
        [id, `+99800001300${index}`, `Promo sinov ${index}`],
      );
    }

    // Tariflar test ichida yaratiladi: mavjud tariflarning narxi
    // o'zgarsa, kutilgan chegirma ham o'zgarib testni yiqitardi.
    await dataSource.query(
      `INSERT INTO subscription_plans
         (id, name, price, "periodDays", tier, "isActive", formats, created_at, updated_at)
       VALUES ($1, $2, 299999, 365, 'GOLD', true, '["AUDIO","EBOOK"]', now(), now()),
              ($3, $4, 99999, 30, 'SILVER', true, '["EBOOK"]', now(), now())
       ON CONFLICT (id) DO NOTHING`,
      [
        PLANS.gold,
        JSON.stringify({ uz: 'Promo sinov Gold' }),
        PLANS.silver,
        JSON.stringify({ uz: 'Promo sinov Silver' }),
      ],
    );

    service = new PromoCodesService(
      dataSource.getRepository(PromoCode),
      dataSource.getRepository(PromoRedemption),
      dataSource.getRepository(SubscriptionPlan),
      dataSource.getRepository(Book),
      dataSource.getRepository(Purchase),
      dataSource.getRepository(UserSubscription),
      dataSource.getRepository(User),
      dataSource,
      audit as never,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM subscription_plans WHERE id = ANY($1)', [
      Object.values(PLANS),
    ]);
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [IDS]);
    await dataSource.destroy();
  });

  async function cleanup() {
    await dataSource.query(
      `DELETE FROM promo_redemptions WHERE promo_code_id IN
         (SELECT id FROM promo_codes WHERE code LIKE $1)`,
      [`${CODE_PREFIX}%`],
    );
    await dataSource.query('DELETE FROM promo_codes WHERE code LIKE $1', [`${CODE_PREFIX}%`]);
    // Bu ikki jadval eski, camelCase ustunli (`"userId"`).
    await dataSource.query('DELETE FROM purchases WHERE "userId" = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM user_subscriptions WHERE "userId" = ANY($1)', [IDS]);
  }

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
    audit.record.mockClear();
  });

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  /** Tugagan obuna: `source` bo'yicha "to'langan" va "sovg'a" farqlanadi. */
  async function subscribe(userId: string, source: 'PAYMENT' | 'REWARD'): Promise<void> {
    await dataSource.query(
      `INSERT INTO user_subscriptions
         ("userId", "planId", status, amount, source, "startsAt", "expiresAt",
          created_at, updated_at)
       VALUES ($1, $2, 'EXPIRED', 299999, $3, now() - interval '1 year',
               now() - interval '1 day', now(), now())`,
      [userId, PLANS.gold, source],
    );
  }

  /** Foydalanish yozuvi — to'lov oqimi hozir yaratmaydi, test o'zi qo'yadi. */
  async function redeem(
    promoId: string,
    userId: string,
    status: PromoRedemptionStatus,
    discount = 30000,
  ): Promise<void> {
    await dataSource.query(
      `INSERT INTO promo_redemptions
         (promo_code_id, user_id, kind, target_id, order_amount, discount_amount,
          final_amount, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 299999, $5, $6, $7, now(), now())`,
      [
        promoId,
        userId,
        PromoRedemptionKind.SUBSCRIPTION,
        PLANS.gold,
        discount,
        299999 - discount,
        status,
      ],
    );
  }

  describe('CRUD', () => {
    it('kod katta harfda saqlanadi va takrori 409 beradi', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo(base);
      expect(created.code).toBe(`${CODE_PREFIX}10`);
      expect(created.status).toBe(PromoStatus.ACTIVE);
      expect(created.redemptionsCount).toBe(0);

      await expect(service.createPromo(base)).rejects.toThrow(/promo.code_taken/);
    });

    it('o‘chirilgan kod qiymatini qayta ishlatish mumkin', async () => {
      if (skipIfNoDb()) return;
      // Unikal indeks partial (`WHERE deleted_at IS NULL`) —
      // loyihadagi naqsh.
      const created = await service.createPromo(base);
      await service.removePromo(created.id);

      const again = await service.createPromo(base);
      expect(again.id).not.toBe(created.id);
    });

    it('o‘chirilgan kod ro‘yxatda ko‘rinmaydi', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo(base);
      await service.removePromo(created.id);

      const list = await service.list(Object.assign(new PaginationDto(), { page: 1, limit: 50 }));
      expect(list.items.some((item) => item.id === created.id)).toBe(false);
    });

    it('foydalanilgan kod qiymatini o‘zgartirib bo‘lmaydi', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo(base);
      await redeem(created.id, USERS.main, PromoRedemptionStatus.PAID);

      await expect(service.updatePromo(created.id, { code: `${CODE_PREFIX}99` })).rejects.toThrow(
        /promo.code_used/,
      );

      // O'sha kodni qaytarib yuborish xato emas (§7.1).
      const same = await service.updatePromo(created.id, { code: created.code, value: 20 });
      expect(same.value).toBe(20);
    });

    it('PATCH berilmagan maydonlarni saqlaydi', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo({ ...base, note: 'Kuzgi aksiya', maxPerUser: 1 });

      const updated = await service.updatePromo(created.id, { value: 15 });
      expect(updated.value).toBe(15);
      expect(updated.note).toBe('Kuzgi aksiya');
      expect(updated.maxPerUser).toBe(1);
    });

    it('maydonlar orasidagi qoida PATCH‘da ham ishlaydi', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo({ ...base, maxRedemptions: 5, maxPerUser: 5 });

      await expect(service.updatePromo(created.id, { maxPerUser: 6 })).rejects.toThrow(
        /promo.per_user_over_total/,
      );
    });

    it('hisoblagichlar `PAID` yozuvlardan olinadi', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo(base);
      await redeem(created.id, USERS.main, PromoRedemptionStatus.PAID, 30000);
      await redeem(created.id, USERS.other, PromoRedemptionStatus.PAID, 20000);
      // `PENDING` va `FAILED` hisobotga kirmaydi.
      await redeem(created.id, USERS.payer, PromoRedemptionStatus.PENDING, 99999);
      await redeem(created.id, USERS.payer, PromoRedemptionStatus.FAILED, 99999);

      const detail = await service.detail(created.id);
      expect(detail.redemptionsCount).toBe(2);
      expect(detail.totalDiscountAmount).toBe(50000);
    });

    it('o‘zgarishlar audit jurnaliga tushadi', async () => {
      if (skipIfNoDb()) return;
      // Moliyaviy o'zgarish: kim, qachon, nimani o'zgartirgani
      // ko'rinib turishi kerak (`commerce…` §7, Audit qatori).
      const actor = { id: USERS.main, context: { ip: '10.0.0.1', userAgent: 'sinov' } };

      const created = await service.createPromo(base, actor);
      await service.updatePromo(created.id, { value: 25 }, actor);
      await service.removePromo(created.id, actor);

      const actions = audit.record.mock.calls.map((call) => call[0].action);
      expect(actions).toEqual(['CREATE', 'UPDATE', 'DELETE']);

      const update = audit.record.mock.calls[1][0];
      expect(update).toMatchObject({
        actorId: USERS.main,
        entityType: 'PROMO_CODE',
        entityId: created.id,
        entityLabel: created.code,
        ip: '10.0.0.1',
      });
      // Eski va yangi qiymat ikkisi ham yoziladi.
      expect(update.before.value).toBe(10);
      expect(update.after.value).toBe(25);
    });

    it('qidiruv kod va izoh bo‘yicha, registrga qaramaydi', async () => {
      if (skipIfNoDb()) return;
      await service.createPromo({ ...base, note: 'Telegram konkurs' });

      const byCode = await service.list(
        Object.assign(new PaginationDto(), { page: 1, limit: 10, search: 'zztest' }),
      );
      const byNote = await service.list(
        Object.assign(new PaginationDto(), { page: 1, limit: 10, search: 'telegram' }),
      );
      expect(byCode.items.length).toBeGreaterThan(0);
      expect(byNote.items.length).toBeGreaterThan(0);
    });
  });

  describe('ommaviy generatsiya', () => {
    it('so‘ralgan sondagi noyob kod yaratadi', async () => {
      if (skipIfNoDb()) return;
      const result = await service.generate({
        ...generateBase,
        count: 60,
        prefix: CODE_PREFIX,
        length: 6,
        source: PromoSource.CAMPAIGN,
      });

      expect(result.count).toBe(60);
      // 1000 kodga 1000 qator jurnal yozilmasin: bitta yozuv.
      expect(audit.record).toHaveBeenCalledTimes(1);
      expect(audit.record.mock.calls[0][0]).toMatchObject({ entityId: 'bulk' });
      expect(new Set(result.codes).size).toBe(60);
      for (const code of result.codes) {
        expect(code).toMatch(new RegExp(`^${CODE_PREFIX}[A-Z0-9]{6}$`));
      }

      const [row] = await dataSource.query(
        `SELECT count(*)::int AS total FROM promo_codes WHERE code LIKE $1 AND source = 'CAMPAIGN'`,
        [`${CODE_PREFIX}%`],
      );
      expect(row.total).toBe(60);
    });

    it('mavjud kod bilan to‘qnashmaydi', async () => {
      if (skipIfNoDb()) return;
      // Alifbo 32 belgi, uzunlik 4 — 1 048 576 variant; to'qnashuv
      // ehtimoli kichik, lekin tekshiruv baribir bazaga qaraydi.
      const first = await service.generate({
        ...generateBase,
        count: 30,
        prefix: CODE_PREFIX,
        length: 4,
      });
      const second = await service.generate({
        ...generateBase,
        count: 30,
        prefix: CODE_PREFIX,
        length: 4,
      });

      const all = new Set([...first.codes, ...second.codes]);
      expect(all.size).toBe(60);
    });

    it('chegaradan oshsa hech narsa yozilmaydi', async () => {
      if (skipIfNoDb()) return;
      await expect(
        service.generate({ ...generateBase, count: 1001, prefix: CODE_PREFIX, length: 6 }),
      ).rejects.toThrow(/promo.invalid_count/);

      const [row] = await dataSource.query(
        'SELECT count(*)::int AS total FROM promo_codes WHERE code LIKE $1',
        [`${CODE_PREFIX}%`],
      );
      expect(row.total).toBe(0);
    });
  });

  describe('tekshirish', () => {
    it('chegirmani hisoblab beradi va yozmaydi', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo(base);

      const result = await service.validate(USERS.main, {
        code: created.code,
        planId: PLANS.gold,
      });

      expect(result).toEqual({
        valid: true,
        discountPercent: 10,
        discountAmount: 30000,
        finalPrice: 269999,
        expiresAt: null,
      });

      // Tekshirish yozuv qoldirmaydi: band qilish to'lov oqimiga
      // ulanganda qo'shiladi.
      const [row] = await dataSource.query(
        'SELECT count(*)::int AS total FROM promo_redemptions WHERE promo_code_id = $1',
        [created.id],
      );
      expect(row.total).toBe(0);
    });

    it('tarif yoki kitob — bittasi majburiy', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo(base);

      await expect(service.validate(USERS.main, { code: created.code })).rejects.toThrow(
        /promo.invalid_target/,
      );
      await expect(
        service.validate(USERS.main, {
          code: created.code,
          planId: PLANS.gold,
          bookId: PLANS.silver,
        }),
      ).rejects.toThrow(/promo.invalid_target/);
    });

    it('holat xabari aniq bo‘ladi', async () => {
      if (skipIfNoDb()) return;
      const disabled = await service.createPromo({
        ...base,
        code: `${CODE_PREFIX}OFF`,
        isActive: false,
      });
      const expired = await service.createPromo({
        ...base,
        code: `${CODE_PREFIX}OLD`,
        validUntil: '2020-01-01T00:00:00.000Z',
      });
      const scheduled = await service.createPromo({
        ...base,
        code: `${CODE_PREFIX}NEW`,
        validFrom: '2099-01-01T00:00:00.000Z',
      });

      const target = { planId: PLANS.gold };
      await expect(
        service.validate(USERS.main, { code: disabled.code, ...target }),
      ).rejects.toThrow(/promo.not_active/);
      await expect(service.validate(USERS.main, { code: expired.code, ...target })).rejects.toThrow(
        /promo.expired/,
      );
      await expect(
        service.validate(USERS.main, { code: scheduled.code, ...target }),
      ).rejects.toThrow(/promo.not_started/);
    });

    it('umumiy limit tugasa qabul qilinmaydi', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo({ ...base, maxRedemptions: 2 });
      await redeem(created.id, USERS.main, PromoRedemptionStatus.PAID);
      await redeem(created.id, USERS.other, PromoRedemptionStatus.PAID);

      await expect(
        service.validate(USERS.payer, { code: created.code, planId: PLANS.gold }),
      ).rejects.toThrow(/promo.exhausted/);
    });

    it('`PENDING` foydalanish umumiy limitni ham band qiladi', async () => {
      if (skipIfNoDb()) return;
      // Adminka ko'rsatadigan `redemptionsCount` faqat `PAID` (§7.1),
      // lekin limit **band qilingan** bo'yicha: aks holda N kishi bir
      // vaqtda buyurtma ochib `maxRedemptions` dan oshib ketardi.
      const created = await service.createPromo({ ...base, maxRedemptions: 2 });
      await redeem(created.id, USERS.main, PromoRedemptionStatus.PAID);
      await redeem(created.id, USERS.other, PromoRedemptionStatus.PENDING);

      await expect(
        service.validate(USERS.payer, { code: created.code, planId: PLANS.gold }),
      ).rejects.toThrow(/promo.exhausted/);

      // Adminka esa baribir bitta to'langan foydalanishni ko'rsatadi.
      const detail = await service.detail(created.id);
      expect(detail.redemptionsCount).toBe(1);
      expect(detail.status).toBe(PromoStatus.ACTIVE);
    });

    it('`PENDING` foydalanish ham `maxPerUser` ni band qiladi', async () => {
      if (skipIfNoDb()) return;
      // Aks holda foydalanuvchi bir vaqtda ikki buyurtma ochib
      // limitni chetlab o'tardi.
      const created = await service.createPromo({ ...base, maxPerUser: 1 });
      await redeem(created.id, USERS.main, PromoRedemptionStatus.PENDING);

      await expect(
        service.validate(USERS.main, { code: created.code, planId: PLANS.gold }),
      ).rejects.toThrow(/promo.per_user_limit/);
      // Boshqa foydalanuvchiga ta'sir qilmaydi.
      await expect(
        service.validate(USERS.other, { code: created.code, planId: PLANS.gold }),
      ).resolves.toMatchObject({ valid: true });
    });

    it('shaxsiy kod faqat egasiga', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo({ ...base, ownerUserId: USERS.main });

      await expect(
        service.validate(USERS.main, { code: created.code, planId: PLANS.gold }),
      ).resolves.toMatchObject({ valid: true });
      await expect(
        service.validate(USERS.other, { code: created.code, planId: PLANS.gold }),
      ).rejects.toThrow(/promo.not_owner/);
    });

    it('`firstPurchaseOnly` to‘lov qilganni rad etadi', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo({ ...base, firstPurchaseOnly: true });
      await subscribe(USERS.payer, 'PAYMENT');

      await expect(
        service.validate(USERS.main, { code: created.code, planId: PLANS.gold }),
      ).resolves.toMatchObject({ valid: true });
      await expect(
        service.validate(USERS.payer, { code: created.code, planId: PLANS.gold }),
      ).rejects.toThrow(/promo.first_purchase_only/);
    });

    it('sovg‘a obunasi birinchi xaridni kuydirmaydi', async () => {
      if (skipIfNoDb()) return;
      // Sovg'a/mukofot obunasi ham `ACTIVE`/`EXPIRED` bo'ladi va
      // admin sovg'asi `amount` ga tarif narxini yozadi, ya'ni
      // summa bo'yicha ajratib bo'lmaydi — `source` bo'yicha filtr
      // kerak. Filtrsiz sovg'a olgan odam promokodni yo'qotardi.
      const created = await service.createPromo({ ...base, firstPurchaseOnly: true });
      await subscribe(USERS.other, 'REWARD');

      await expect(
        service.validate(USERS.other, { code: created.code, planId: PLANS.gold }),
      ).resolves.toMatchObject({ valid: true });
    });

    it('`planIds` va `tierCodes` birga — ikkalasiga mos bo‘lishi kerak', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo({
        ...base,
        planIds: [PLANS.gold, PLANS.silver],
        tierCodes: ['GOLD'] as never,
      });

      await expect(
        service.validate(USERS.main, { code: created.code, planId: PLANS.gold }),
      ).resolves.toMatchObject({ valid: true });
      // Silver `planIds` da bor, lekin darajasi mos emas.
      await expect(
        service.validate(USERS.main, { code: created.code, planId: PLANS.silver }),
      ).rejects.toThrow(/promo.not_applicable/);
    });

    it('obunaga tegishli kod kitobga qo‘llanmaydi', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo(base);
      const [book] = await dataSource.query(
        `SELECT id FROM books WHERE deleted_at IS NULL LIMIT 1`,
      );
      if (!book) return;

      await expect(
        service.validate(USERS.main, { code: created.code, bookId: book.id }),
      ).rejects.toThrow(/promo.not_applicable/);
    });

    it('qat‘iy chegirma narxdan oshmaydi', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo({
        ...base,
        type: PromoType.FIXED,
        value: 500000,
      });

      const result = await service.validate(USERS.main, {
        code: created.code,
        planId: PLANS.silver,
      });
      expect(result.discountAmount).toBe(99999);
      expect(result.finalPrice).toBe(0);
    });

    it('noma‘lum kod topilmadi', async () => {
      if (skipIfNoDb()) return;
      await expect(
        service.validate(USERS.main, { code: `${CODE_PREFIX}NONE`, planId: PLANS.gold }),
      ).rejects.toThrow(/promo.not_found/);
    });

    it('o‘chirilgan kod qabul qilinmaydi', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo(base);
      await service.removePromo(created.id);

      await expect(
        service.validate(USERS.main, { code: created.code, planId: PLANS.gold }),
      ).rejects.toThrow(/promo.not_found/);
    });
  });

  describe('foydalanishlar tarixi', () => {
    it('eng yangisi birinchi, telefon masklangan', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo(base);
      await redeem(created.id, USERS.main, PromoRedemptionStatus.PAID, 10000);
      await redeem(created.id, USERS.other, PromoRedemptionStatus.PAID, 20000);

      const page = await service.redemptions(
        created.id,
        Object.assign(new PaginationDto(), { page: 1, limit: 10 }),
      );

      expect(page.meta.total).toBe(2);
      expect(page.items[0].discountAmount).toBe(20000);
      expect(page.items[0].userPhone).toMatch(/^\+998 •• ••• •• \d{2}$/);
      expect(page.items[0].targetTitle).toMatchObject({ uz: 'Promo sinov Gold' });
    });

    it('foydalanish bo‘lmasa bo‘sh ro‘yxat', async () => {
      if (skipIfNoDb()) return;
      const created = await service.createPromo(base);

      const page = await service.redemptions(
        created.id,
        Object.assign(new PaginationDto(), { page: 1, limit: 10 }),
      );
      expect(page.meta.total).toBe(0);
      expect(page.items).toEqual([]);
    });
  });
});
