import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, Repository } from 'typeorm';
import { StorageService } from '@storage';
import { SettingsService } from '@modules/settings/settings.service';
import { PaymentProvider } from '@modules/payment/payment-provider.interface';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { SubscriptionPlan } from './subscription-plan.entity';
import { SubscriptionSource } from './subscription-source.enum';
import { UserSubscription } from './user-subscription.entity';
import { SubscriptionsService } from './subscriptions.service';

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

/**
 * Q11 (mobil feedback §2.1): tanlangan tarif foydalanuvchiga hech
 * narsa qo'shmasa — `409 DOWNGRADE_NOT_ALLOWED`.
 *
 * Qoida **`formats` bo'yicha**, `tier` yorlig'i bo'yicha emas:
 * kirish huquqini aynan `formats` hal qiladi va `tier`
 * to'ldirilmagan bo'lishi ham mumkin.
 */
describe('SubscriptionsService — pastga tushirish himoyasi', () => {
  const GOLD = [BookFormat.EBOOK, BookFormat.AUDIO];
  const SILVER = [BookFormat.EBOOK];
  const AUDIO_ONLY = [BookFormat.AUDIO];

  interface ActiveSub {
    formats: BookFormat[] | null;
    source?: SubscriptionSource;
  }

  const makeService = (active: ActiveSub[], targetFormats: BookFormat[] | null) => {
    const plan = Object.assign(new SubscriptionPlan(), {
      id: 'p-1',
      isActive: true,
      price: 20_000,
      periodDays: 30,
      name: { uz: 'Tarif' },
      formats: targetFormats,
    });

    const save = jest.fn(async (row: Record<string, unknown>) => ({ id: 's-1', ...row }));
    const subRepo = {
      find: jest.fn().mockResolvedValue(
        active.map((sub) => ({
          formats: sub.formats,
          source: sub.source ?? SubscriptionSource.PAYMENT,
          expiresAt: new Date(Date.now() + 1e9),
        })),
      ),
      create: jest.fn((row: unknown) => row),
      save,
      findOne: jest.fn(),
    } as unknown as Repository<UserSubscription>;

    return new SubscriptionsService(
      { findOne: jest.fn().mockResolvedValue(plan) } as unknown as Repository<SubscriptionPlan>,
      subRepo,
      {} as PaymentProvider,
      txDataSource(save),
      { get: () => [] } as unknown as ConfigService,
      {} as StorageService,
      { get: async () => null } as unknown as SettingsService,
      queueStub,
      promoStub(),
    );
  };

  const buy = (active: ActiveSub[], target: BookFormat[] | null) =>
    makeService(active, target).subscribe('u-1', { planId: 'p-1' });

  describe('asosiy qoida', () => {
    it('Gold faol → Silver xaridi 409', async () => {
      await expect(buy([{ formats: GOLD }], SILVER)).rejects.toBeInstanceOf(ConflictException);
    });

    it('javobda `DOWNGRADE_NOT_ALLOWED` kodi bor', async () => {
      expect.assertions(1);
      await buy([{ formats: GOLD }], SILVER).catch((error: ConflictException) => {
        expect(error.getResponse()).toMatchObject({ code: 'DOWNGRADE_NOT_ALLOWED' });
      });
    });

    /** Teng — uzaytirish (`renewalAddsToCurrent`). */
    it('Gold faol → Gold uzaytirish ruxsat', async () => {
      await expect(buy([{ formats: GOLD }], GOLD)).resolves.toBeDefined();
    });

    it('Silver faol → Silver uzaytirish ruxsat', async () => {
      await expect(buy([{ formats: SILVER }], SILVER)).resolves.toBeDefined();
    });

    it('Silver faol → Gold yuksaltirish ruxsat', async () => {
      await expect(buy([{ formats: SILVER }], GOLD)).resolves.toBeDefined();
    });

    it('obunasi yo‘q → har qanday tarif ruxsat', async () => {
      await expect(buy([], SILVER)).resolves.toBeDefined();
    });

    it('kesishmaydigan obuna to‘smaydi', async () => {
      await expect(buy([{ formats: AUDIO_ONLY }], SILVER)).resolves.toBeDefined();
    });
  });

  describe('sovg‘a va sovrin to‘smaydi', () => {
    /**
     * 3 kunlik Gold sovg'asi olgan odam 30 kunlik Silver ni
     * **uzaytira olmasdi** va sovg'a tugagach umuman obunasiz
     * qolardi — ya'ni to'lamoqchi bo'lgan odamga to'lovning oldi
     * to'silardi.
     */
    it.each([SubscriptionSource.REWARD, SubscriptionSource.PRIZE, SubscriptionSource.TRIAL])(
      '%s manbali Gold faol → Silver xaridi ruxsat',
      async (source) => {
        await expect(buy([{ formats: GOLD, source }], SILVER)).resolves.toBeDefined();
      },
    );

    it("to'langan Silver + sovg'a Gold → Silver uzaytirish ruxsat", async () => {
      await expect(
        buy(
          [
            { formats: SILVER, source: SubscriptionSource.PAYMENT },
            { formats: GOLD, source: SubscriptionSource.REWARD },
          ],
          SILVER,
        ),
      ).resolves.toBeDefined();
    });
  });

  describe('bir nechta obuna', () => {
    /**
     * Qoida **har bir obuna bo'yicha alohida**: birlashma bo'yicha
     * bo'lsa, faqat-audio va faqat-e-kitob obunalari birga faol
     * bo'lganda **ikkalasini ham** uzaytirib bo'lmasdi.
     */
    it('faqat-audio + faqat-e-kitob → ikkisi ham uzaytiriladi', async () => {
      const stacked: ActiveSub[] = [{ formats: SILVER }, { formats: AUDIO_ONLY }];

      await expect(buy(stacked, SILVER)).resolves.toBeDefined();
      await expect(buy(stacked, AUDIO_ONLY)).resolves.toBeDefined();
    });

    it("bittasi to'liq qamrasa — to'siladi", async () => {
      await expect(buy([{ formats: SILVER }, { formats: GOLD }], SILVER)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });

  describe("bo'sh `formats`", () => {
    /** Bo'sh `formats` — "ikkalasi" degani (`resolveFormats`). */
    it("bo'sh formatli faol obuna Gold kuchiga ega", async () => {
      await expect(buy([{ formats: [] }], SILVER)).rejects.toBeInstanceOf(ConflictException);
    });

    it("bo'sh formatli tarif Gold deb qaraladi — ruxsat", async () => {
      await expect(buy([{ formats: SILVER }], [])).resolves.toBeDefined();
      await expect(buy([{ formats: null }], null)).resolves.toBeDefined();
    });
  });

  it("tarif faol bo'lmasa — avval shu xato", async () => {
    const service = makeService([{ formats: GOLD }], SILVER);

    ((service as any).repository.findOne as jest.Mock).mockResolvedValue(
      Object.assign(new SubscriptionPlan(), { id: 'p-1', isActive: false, formats: SILVER }),
    );

    await expect(service.subscribe('u-1', { planId: 'p-1' })).rejects.toThrow(/plan_inactive/);
  });
});
