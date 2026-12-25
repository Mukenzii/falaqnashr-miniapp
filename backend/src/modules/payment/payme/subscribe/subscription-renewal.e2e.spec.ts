import { randomBytes } from 'crypto';
import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { SUBSCRIPTION_DEFAULT } from '@modules/settings/defaults/subscription.defaults';
import { CardTokenCipher } from './card-token.cipher';
import { PaymeCard } from './payme-card.entity';
import { PaymeCardsService } from './payme-cards.service';
import { PaymePayService } from './payme-pay.service';
import { PaymeOrderType } from '../payme-order-type.enum';
import { PaymeReceipt } from './payme-receipt.entity';
import { PaymeReceiptState } from './payme-subscribe.constants';
import { PaymeSubscribeClient } from './payme-subscribe.client';
import { SubscriptionRenewalService } from './subscription-renewal.service';

/** Promokod xizmati — bu testlarda ishlatilmaydi (chegirmasiz oqim). */
const promoStub = () =>
  ({
    reserve: jest.fn(),
    markPaid: jest.fn(),
    markFailed: jest.fn(),
    markRefunded: jest.fn(),
  }) as never;

loadEnv();

/**
 * Avtomatik yangilash — **haqiqiy bazada**, to'liq zanjir bo'yicha:
 * obuna → yangi `PENDING` qator → chek → to'lov → faollashtirish.
 *
 * Nega mock yetmaydi: eng muhim kafolat — **ikki marta pul
 * yechilmasligi** — ikki narsaga tayanadi va ikkisi ham faqat bazada
 * bor: `UQ_user_subscriptions_live_renewal` cheklovi va bayroqning
 * eski qatordan yangisiga **ko'chishi**. Jadvalda `ACTIVE` ni
 * `EXPIRED` ga o'tkazadigan ish yo'q, ya'ni bayroq joyida qolsa skaner
 * muddati o'tgan qatorni har kuni qayta yangilaganday bo'lardi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USER = '00000000-0000-4000-8000-0000001799a1';
const PLAN_ID = '00000000-0000-4000-8000-0000001799b1';
const PERIOD_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const KEK = randomBytes(32).toString('base64');

describe('Obunani avtomatik yangilash (baza bilan)', () => {
  let dataSource: DataSource;
  let subscriptions: SubscriptionsService;
  let renewal: SubscriptionRenewalService;
  let pay: PaymePayService;
  let client: jest.Mocked<PaymeSubscribeClient>;
  let notifications: jest.Mocked<Queue>;
  let cards: PaymeCardsService;
  let card: PaymeCard;
  let available = true;
  let receiptCounter = 0;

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

    await dataSource.query(
      `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
       VALUES ($1, '+998000017991', 'Yangilash sinov', 'USER', true, now(), now())
       ON CONFLICT (id) DO NOTHING`,
      [USER],
    );
    await dataSource.query(
      `INSERT INTO subscription_plans
         (id, name, price, "periodDays", tier, "isActive", formats, created_at, updated_at)
       VALUES ($1, $2, 49000, $3, 'GOLD', true, '["AUDIO","EBOOK"]', now(), now())
       ON CONFLICT (id) DO NOTHING`,
      [PLAN_ID, JSON.stringify({ uz: 'Yangilash sinov Gold' }), PERIOD_DAYS],
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM subscription_plans WHERE id = $1', [PLAN_ID]);
    await dataSource.query('DELETE FROM users WHERE id = $1', [USER]);
    await dataSource.destroy();
  });

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
    receiptCounter = 0;

    const cipher = new CardTokenCipher({
      get: (key: string) => (key === 'payme.subscribe.cardKek' ? KEK : undefined),
    } as unknown as ConfigService);

    client = {
      enabled: true,
      cardsCheck: jest.fn(async (token: string) => ({
        number: '860006******6311',
        expire: '03/99',
        token,
        recurrent: true,
        verify: true,
      })),
      cardsRemove: jest.fn().mockResolvedValue(true),
      receiptsCreate: jest.fn(async () => {
        receiptCounter += 1;
        return { _id: `chek-${receiptCounter}`, state: PaymeReceiptState.CREATED };
      }),
      receiptsPay: jest.fn(async (receiptId: string) => ({
        _id: receiptId,
        state: PaymeReceiptState.PAID,
        pay_time: Date.now(),
        cancel_time: 0,
      })),
      receiptsCheck: jest.fn().mockResolvedValue(PaymeReceiptState.PAID),
      publicConfig: { merchantId: 'kassa', apiUrl: 'https://checkout.test.paycom.uz/api' },
    } as unknown as jest.Mocked<PaymeSubscribeClient>;

    subscriptions = new SubscriptionsService(
      dataSource.getRepository(SubscriptionPlan),
      dataSource.getRepository(UserSubscription),
      { pay: jest.fn() } as never,
      dataSource,
      { get: () => undefined } as never,
      {} as never,
      // `autoRenewRules` shu kalitdan o'qiydi.
      { get: jest.fn().mockResolvedValue(SUBSCRIPTION_DEFAULT) } as never,
      { add: jest.fn() } as never,
      promoStub(),
    );

    // Karta servisi obuna servisiga tayanadi (karta o'chirilganda
    // `autoRenew` bayrog'ini o'chiradi), shuning uchun u keyin
    // quriladi.
    cards = new PaymeCardsService(
      dataSource.getRepository(PaymeCard),
      cipher,
      client,
      dataSource,
      subscriptions,
    );
    card = await cards.register(USER, 'tok-1');

    pay = new PaymePayService(
      dataSource.getRepository(PaymeReceipt),
      cards,
      client,
      {
        resolveOwnedPendingOrder: jest.fn(async () => ({
          amountSom: 49_000,
          title: 'Yangilash sinov Gold',
          fiscal: undefined,
        })),
        markPaid: (_type: unknown, orderId: string, txnId: string) =>
          subscriptions.activateByProvider(orderId, txnId),
        ensureAcorns: jest.fn(),
      } as never,
      // **Haqiqiy** obuna servisi, soxta emas: `autoRenew: true`
      // bilan to'lov bayroqni rostdan qo'yishi faqat shu yerda —
      // jonli bazada — tekshiriladi. Soxta `jest.fn()` bo'lsa,
      // `armAutoRenew` ni `markPaid` dan **oldin** ko'chirish ham
      // testlarni yashil qoldirardi, holbuki prodda bu funksiyani
      // butunlay ishlamas holga keltiradi (obuna hali `PENDING`,
      // `findAutoRenewTarget` hech narsa topmaydi).
      subscriptions,
      { add: jest.fn() } as unknown as Queue,
    );

    notifications = { add: jest.fn() } as unknown as jest.Mocked<Queue>;
    renewal = new SubscriptionRenewalService(subscriptions, pay, notifications);
  });

  async function cleanup(): Promise<void> {
    await dataSource.query('DELETE FROM payme_receipts WHERE "userId" = $1', [USER]);
    await dataSource.query(
      'UPDATE user_subscriptions SET "renewedFromId" = NULL WHERE "userId" = $1',
      [USER],
    );
    await dataSource.query('DELETE FROM user_subscriptions WHERE "userId" = $1', [USER]);
    await dataSource.query('DELETE FROM payme_cards WHERE "userId" = $1', [USER]);
  }

  /**
   * Bugun tugaydigan (hali faol), avtomatik yangilanadigan obuna.
   *
   * Aynan shu holat normal: skaner tugash kuni ishlaydi va obuna hali
   * amal qilib turadi.
   */
  async function expiredAutoSub(over: Partial<UserSubscription> = {}): Promise<UserSubscription> {
    const repo = dataSource.getRepository(UserSubscription);
    const expiresAt = new Date(Date.now() + 60_000);
    return repo.save(
      repo.create({
        userId: USER,
        planId: PLAN_ID,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(expiresAt.getTime() - PERIOD_DAYS * DAY_MS),
        expiresAt,
        autoRenew: true,
        renewCardId: card.id,
        renewAttempts: 0,
        amount: 49_000,
        ...over,
      }),
    );
  }

  const dbIt = (name: string, fn: () => Promise<void>) =>
    it(name, async () => {
      if (!available) return;
      await fn();
    });

  /**
   * `POST /payments/payme/pay { autoRenew: true }` — to'lov o'tgach
   * bayroq rostdan qo'yiladimi (mobil taklifi 2026-11-07 §2a).
   *
   * **Nega aynan jonli bazada.** Butun mexanizm `setAutoRenew` ning
   * `findAutoRenewTarget` orqali **amal qilayotgan to'langan**
   * obunani topishiga tayanadi, u esa `markPaid` →
   * `activateByProvider` obunani `ACTIVE` qilishi bilan paydo
   * bo'ladi. Soxta obuna servisi bilan bu bog'liqlik ko'rinmaydi:
   * `armAutoRenew` ni `markPaid` dan oldin ko'chirsa ham testlar
   * yashil qolar, prodda esa funksiya butunlay ishlamasdi.
   */
  dbIt('to`lov `autoRenew` bilan — bayroq rostdan qo`yiladi', async () => {
    const repo = dataSource.getRepository(UserSubscription);
    const pending = await repo.save(
      repo.create({
        userId: USER,
        planId: PLAN_ID,
        status: SubscriptionStatus.PENDING,
        amount: 49_000,
        autoRenew: false,
      }),
    );

    const res = await pay.pay(USER, {
      type: PaymeOrderType.SUBSCRIPTION,
      orderId: pending.id,
      cardId: card.id,
      autoRenew: true,
    });

    expect(res.isPaid).toBe(true);
    const after = await repo.findOneByOrFail({ id: pending.id });
    expect(after.status).toBe(SubscriptionStatus.ACTIVE);
    expect(after.autoRenew).toBe(true);
    // Pul yechiladigan karta — shu to'lovda ishlatilgani.
    expect(after.renewCardId).toBe(card.id);
  });

  /** `autoRenew` so'ralmasa bayroq o'chiq qoladi. */
  dbIt('to`lov `autoRenew` siz — bayroq o`chiq qoladi', async () => {
    const repo = dataSource.getRepository(UserSubscription);
    const pending = await repo.save(
      repo.create({
        userId: USER,
        planId: PLAN_ID,
        status: SubscriptionStatus.PENDING,
        amount: 49_000,
        autoRenew: false,
      }),
    );

    await pay.pay(USER, {
      type: PaymeOrderType.SUBSCRIPTION,
      orderId: pending.id,
      cardId: card.id,
    });

    const after = await repo.findOneByOrFail({ id: pending.id });
    expect(after.status).toBe(SubscriptionStatus.ACTIVE);
    expect(after.autoRenew).toBe(false);
    expect(after.renewCardId).toBeNull();
  });

  /**
   * **Karta o'chirilgan bo'lsa bayroq qo'yilmaydi.** Kartalar
   * `softRemove` bilan o'chiriladi, ya'ni chekning `cardId` si
   * o'chirilgan kartaga ishora qilib turaveradi — tekshiruvsiz
   * ilova "o'chirilgan kartadan yechiladi" deb ko'rsatardi
   * (2026-11-06 §3.2 qarori bartaraf etgan yolg'on holat).
   */
  dbIt('to`lovdan keyin karta o`chirilsa bayroq qo`yilmaydi', async () => {
    const repo = dataSource.getRepository(UserSubscription);
    const pending = await repo.save(
      repo.create({
        userId: USER,
        planId: PLAN_ID,
        status: SubscriptionStatus.PENDING,
        amount: 49_000,
        autoRenew: false,
      }),
    );

    // Chek yaratiladi va `autoRenewRequested = true` yoziladi,
    // lekin to'lov hali tasdiqlanmaydi.
    (client.receiptsPay as jest.Mock).mockResolvedValueOnce({
      _id: 'chek-kutilmoqda',
      state: PaymeReceiptState.DEBITING,
      pay_time: 0,
      cancel_time: 0,
    });
    await pay.pay(USER, {
      type: PaymeOrderType.SUBSCRIPTION,
      orderId: pending.id,
      cardId: card.id,
      autoRenew: true,
    });

    // Foydalanuvchi kartani o'chiradi, keyin fon ishi chekni
    // yakunlaydi.
    await cards.remove(USER, card.id);
    const receipt = await dataSource
      .getRepository(PaymeReceipt)
      .findOneByOrFail({ orderId: pending.id });
    await pay.settleByReceiptId(receipt.receiptId);

    const after = await repo.findOneByOrFail({ id: pending.id });
    expect(after.status).toBe(SubscriptionStatus.ACTIVE);
    expect(after.autoRenew).toBe(false);
  });

  dbIt('to`liq zanjir: muddati tugagan obuna yangilanadi', async () => {
    const old = await expiredAutoSub();

    const result = await renewal.runDailyScan();

    expect(result).toMatchObject({ renewed: 1, failed: 0, pending: 0 });

    const rows = await dataSource.getRepository(UserSubscription).find({
      where: { userId: USER },
      order: { createdAt: 'ASC' },
    });
    expect(rows).toHaveLength(2);

    // Eski qator: bayroq olingan, kirish esa muddati bilan tugagan.
    const previous = rows.find((row) => row.id === old.id)!;
    expect(previous.autoRenew).toBe(false);
    expect(previous.renewCardId).toBeNull();

    // Yangi qator: faol, bayroq o'tgan, muddat eskisining ustiga qo'yilgan.
    const next = rows.find((row) => row.id !== old.id)!;
    expect(next.status).toBe(SubscriptionStatus.ACTIVE);
    expect(next.autoRenew).toBe(true);
    expect(next.renewCardId).toBe(card.id);
    expect(next.renewedFromId).toBe(old.id);
    expect(next.amount).toBe(49_000);
    // **Oraliq yo'q:** yangi davr eski muddatning aynan ustiga
    // qo'yiladi, ya'ni birorta kun yo'qolmaydi.
    expect(next.startsAt!.getTime()).toBe(old.expiresAt!.getTime());
    expect(next.expiresAt!.getTime()).toBe(old.expiresAt!.getTime() + PERIOD_DAYS * DAY_MS);
  });

  dbIt('allaqachon tugagan obuna ham yangilanadi (o`tkazib yuborilgan kun)', async () => {
    // Skaner bir kun ishlamay qolsa: davr "hozirdan" boshlanadi,
    // ya'ni foydalanuvchi to'lagan 30 kunini to'liq oladi.
    const old = await expiredAutoSub({ expiresAt: new Date(Date.now() - 2 * DAY_MS) });

    const result = await renewal.runDailyScan();

    expect(result.renewed).toBe(1);
    const next = await dataSource
      .getRepository(UserSubscription)
      .findOneByOrFail({ renewedFromId: old.id });
    expect(next.expiresAt!.getTime()).toBeGreaterThan(Date.now() + (PERIOD_DAYS - 1) * DAY_MS);
  });

  dbIt('ikkinchi yurish qayta pul YECHMAYDI', async () => {
    // Eng qimmat xato: jadvalda `ACTIVE` ni `EXPIRED` ga o'tkazadigan
    // ish yo'q, ya'ni muddati o'tgan qator `ACTIVE` bo'lib qoladi.
    // Bayroq ko'chmasa, skaner uni har kuni qayta yangilardi.
    await expiredAutoSub();

    await renewal.runDailyScan();
    const second = await renewal.runDailyScan();

    expect(second).toMatchObject({ renewed: 0, failed: 0, pending: 0 });
    expect(client.receiptsPay).toHaveBeenCalledTimes(1);
    expect(
      await dataSource.getRepository(UserSubscription).count({ where: { userId: USER } }),
    ).toBe(2);
  });

  dbIt('baza ikkinchi tugallanmagan yangilanishga yo`l bermaydi', async () => {
    const old = await expiredAutoSub();
    const pending = await subscriptions.prepareRenewal(old);

    await expect(
      dataSource.query(
        `INSERT INTO user_subscriptions ("userId", "planId", status, "renewedFromId", created_at, updated_at)
         VALUES ($1, $2, 'PENDING', $3, now(), now())`,
        [USER, PLAN_ID, old.id],
      ),
    ).rejects.toThrow(/UQ_user_subscriptions_live_renewal/);

    // `prepareRenewal` ikkinchi marta o'sha qatorni qaytaradi.
    await expect(subscriptions.prepareRenewal(old)).resolves.toMatchObject({ id: pending.id });
  });

  dbIt('rad etilgan to`lov urinishni oshiradi, chegarada o`chiradi', async () => {
    const old = await expiredAutoSub();
    (client.receiptsPay as jest.Mock).mockResolvedValue({
      _id: 'chek-1',
      state: PaymeReceiptState.CANCELLED,
    });
    (client.receiptsCheck as jest.Mock).mockResolvedValue(PaymeReceiptState.CANCELLED);

    const repo = dataSource.getRepository(UserSubscription);
    for (const expected of [1, 2]) {
      const result = await renewal.runDailyScan();
      expect(result.failed).toBe(1);
      const row = await repo.findOneByOrFail({ id: old.id });
      expect(row.renewAttempts).toBe(expected);
      expect(row.autoRenew).toBe(true);
      expect(notifications.add).not.toHaveBeenCalled();
    }

    // Uchinchi urinish — chegara (`maxAttempts: 3`).
    await renewal.runDailyScan();
    const row = await repo.findOneByOrFail({ id: old.id });
    expect(row.renewAttempts).toBe(3);
    expect(row.autoRenew).toBe(false);
    expect((notifications.add as jest.Mock).mock.calls[0][1].code).toBe(
      'SUBSCRIPTION_RENEW_FAILED',
    );

    // Bayroq o'chgach skaner uni boshqa olmaydi.
    const after = await renewal.runDailyScan();
    expect(after).toMatchObject({ renewed: 0, failed: 0 });
  });

  /**
   * Karta o'chirilganda bayroq **`remove()` ning o'zida** o'chadi
   * (qaror, 2026-11-06), ya'ni skanerga hech narsa qolmaydi va
   * foydalanuvchiga xabar ham yuborilmaydi — u kartani o'zi
   * o'chirgan va buni biladi.
   */
  dbIt('karta o`chirilsa bayroq darhol o`chadi, skanerga ish qolmaydi', async () => {
    const old = await expiredAutoSub();
    await cards.remove(USER, card.id);

    const before = await dataSource.getRepository(UserSubscription).findOneByOrFail({ id: old.id });
    expect(before.autoRenew).toBe(false);
    expect(before.renewCardId).toBeNull();

    const result = await renewal.runDailyScan();

    expect(result).toMatchObject({ stopped: 0, renewed: 0, failed: 0 });
    expect(client.receiptsPay).not.toHaveBeenCalled();
    expect(notifications.add as jest.Mock).not.toHaveBeenCalled();
  });

  /**
   * Skanerning `findAutoRenewWithoutCard` yo'li **ataylab qoldirilgan**:
   * karta boshqa sabab bilan yo'qolishi mumkin (admin aralashuvi, eski
   * ma'lumot). Bu yerda `remove()` chetlab o'tiladi — faqat karta
   * soft-delete qilinadi, bayroq joyida qoladi.
   *
   * **Haqiqiy yo'l:** kartalar soft-delete qilinadi, ya'ni qator
   * o'chmaydi va FK `renewCardId` ni `NULL` qilmaydi. Faqat
   * `IS NOT NULL` ga qaragan so'rov o'chirilgan kartadan pul
   * yechishga urinib, uch kun yiqilib turardi.
   */
  dbIt('kartasi yo`qolgan bayroqni skaner to`xtatadi', async () => {
    const old = await expiredAutoSub();
    await dataSource.query('UPDATE payme_cards SET deleted_at = now() WHERE id = $1', [card.id]);

    const result = await renewal.runDailyScan();

    expect(result).toMatchObject({ stopped: 1, renewed: 0, failed: 0 });
    expect(client.receiptsPay).not.toHaveBeenCalled();
    const row = await dataSource.getRepository(UserSubscription).findOneByOrFail({ id: old.id });
    expect(row.autoRenew).toBe(false);
    expect((notifications.add as jest.Mock).mock.calls[0][1].code).toBe(
      'SUBSCRIPTION_RENEW_FAILED',
    );
  });

  dbIt('tarif sotilmay qolsa yangilash to`xtaydi', async () => {
    const old = await expiredAutoSub();
    await dataSource.query('UPDATE subscription_plans SET "isActive" = false WHERE id = $1', [
      PLAN_ID,
    ]);

    try {
      const result = await renewal.runDailyScan();

      expect(result).toMatchObject({ stopped: 1, renewed: 0 });
      expect(client.receiptsPay).not.toHaveBeenCalled();
      const row = await dataSource.getRepository(UserSubscription).findOneByOrFail({ id: old.id });
      expect(row.autoRenew).toBe(false);
    } finally {
      await dataSource.query('UPDATE subscription_plans SET "isActive" = true WHERE id = $1', [
        PLAN_ID,
      ]);
    }
  });

  dbIt('qo`lda uzaytirgandan keyin ikkinchi marta pul YECHILMAYDI', async () => {
    // Foydalanuvchi muddatidan oldin qo'lda uzaytirsa, eski qator
    // `ACTIVE` holicha qoladi. Bayroq eskisida qolsa, skaner eskisini
    // olib yana bir davr sotib olardi.
    const repo = dataSource.getRepository(UserSubscription);
    const old = await expiredAutoSub();

    // Qo'lda xarid: `PENDING` → `activateByProvider`.
    const manual = await repo.save(
      repo.create({
        userId: USER,
        planId: PLAN_ID,
        status: SubscriptionStatus.PENDING,
      }),
    );
    await subscriptions.activateByProvider(manual.id, 'qolda-1');

    // Bayroq yangi qatorga ko'chdi.
    const movedFrom = await repo.findOneByOrFail({ id: old.id });
    const movedTo = await repo.findOneByOrFail({ id: manual.id });
    expect(movedFrom.autoRenew).toBe(false);
    expect(movedTo.autoRenew).toBe(true);
    expect(movedTo.renewCardId).toBe(card.id);

    const result = await renewal.runDailyScan();

    expect(result).toMatchObject({ renewed: 0, failed: 0, stopped: 0 });
    expect(client.receiptsPay).not.toHaveBeenCalled();
    expect(await repo.count({ where: { userId: USER } })).toBe(2);
  });

  dbIt('"yangilandi" xabarida YANGI sana bo`ladi', async () => {
    const old = await expiredAutoSub();

    await renewal.runDailyScan();

    const next = await dataSource
      .getRepository(UserSubscription)
      .findOneByOrFail({ renewedFromId: old.id });
    const vars = (notifications.add as jest.Mock).mock.calls.at(-1)![1].vars;
    // Eski sana ("bugun tugadi") emas, yangi davr oxiri.
    const expected = new Date(next.expiresAt!.getTime() + 5 * 60 * 60 * 1000);
    const day = String(expected.getUTCDate()).padStart(2, '0');
    const month = String(expected.getUTCMonth() + 1).padStart(2, '0');
    expect(vars.date).toBe(`${day}.${month}.${expected.getUTCFullYear()}`);
  });

  dbIt('sovg`a obunasi avtomatik yangilanmaydi', async () => {
    // Sovg'a uchun yechib olinadigan pul yo'q.
    await expiredAutoSub({ source: 'REWARD' as never, txnId: 'reward' });

    const result = await renewal.runDailyScan();

    expect(result).toMatchObject({ renewed: 0, stopped: 0, failed: 0 });
    expect(client.receiptsPay).not.toHaveBeenCalled();
  });

  dbIt('muddati tugamagan obuna yangilanmaydi', async () => {
    await expiredAutoSub({ expiresAt: new Date(Date.now() + 10 * DAY_MS) });

    const result = await renewal.runDailyScan();

    expect(result.renewed).toBe(0);
    expect(client.receiptsPay).not.toHaveBeenCalled();
  });

  dbIt('faollashgan yangilanishdan keyin ikkinchisi yozilmaydi', async () => {
    // Cheklov `PENDING` bilan cheklangan bo'lsa, yangilanish
    // faollashgandan keyin ishlamay qolardi.
    const old = await expiredAutoSub();
    await renewal.runDailyScan();

    await expect(
      dataSource.query(
        `INSERT INTO user_subscriptions ("userId", "planId", status, "renewedFromId", created_at, updated_at)
         VALUES ($1, $2, 'PENDING', $3, now(), now())`,
        [USER, PLAN_ID, old.id],
      ),
    ).rejects.toThrow(/UQ_user_subscriptions_live_renewal/);
  });

  describe('bayroqni o`chirish', () => {
    dbIt('bayroq HAMMA qatordan olinadi', async () => {
      // Foydalanuvchida ikkita faol to'langan qator bo'lishi mumkin
      // (muddatidan oldin uzaytirsa) va bayroq **eskisida** bo'lishi
      // mumkin. Bitta qatorga yozsak, "o'chirdim" degan odamdan
      // baribir pul yechilaverardi.
      const repo = dataSource.getRepository(UserSubscription);
      const older = await repo.save(
        repo.create({
          userId: USER,
          planId: PLAN_ID,
          status: SubscriptionStatus.ACTIVE,
          startsAt: new Date(),
          expiresAt: new Date(Date.now() + 5 * DAY_MS),
          autoRenew: true,
          renewCardId: card.id,
        }),
      );
      const newer = await repo.save(
        repo.create({
          userId: USER,
          planId: PLAN_ID,
          status: SubscriptionStatus.ACTIVE,
          startsAt: older.expiresAt,
          expiresAt: new Date(Date.now() + 35 * DAY_MS),
          autoRenew: false,
        }),
      );

      await subscriptions.setAutoRenew(USER, false, null);

      expect((await repo.findOneByOrFail({ id: older.id })).autoRenew).toBe(false);
      expect((await repo.findOneByOrFail({ id: newer.id })).autoRenew).toBe(false);
      expect(await repo.count({ where: { userId: USER, autoRenew: true } })).toBe(0);
    });

    dbIt('muddat tugaganidan KEYIN ham o`chirish ishlaydi', async () => {
      // Skaner aynan muddati o'tgan qatorlar bilan ishlaydi: shu
      // oynada foydalanuvchi o'z pulini to'xtata olishi kerak.
      const old = await expiredAutoSub({ expiresAt: new Date(Date.now() - DAY_MS) });

      await expect(subscriptions.setAutoRenew(USER, false, null)).resolves.toBeDefined();

      const row = await dataSource.getRepository(UserSubscription).findOneByOrFail({ id: old.id });
      expect(row.autoRenew).toBe(false);
      expect(row.renewCardId).toBeNull();

      // Skaner endi uni olmaydi.
      expect(await renewal.runDailyScan()).toMatchObject({ renewed: 0, stopped: 0 });
      expect(client.receiptsPay).not.toHaveBeenCalled();
    });

    dbIt('`cancel` ham xuddi shunday ishlaydi', async () => {
      const old = await expiredAutoSub({ expiresAt: new Date(Date.now() - DAY_MS) });

      await subscriptions.cancel(USER);

      expect(
        (await dataSource.getRepository(UserSubscription).findOneByOrFail({ id: old.id }))
          .autoRenew,
      ).toBe(false);
    });

    dbIt('yoqishda bayroq bitta qatorda qoladi', async () => {
      const repo = dataSource.getRepository(UserSubscription);
      const older = await repo.save(
        repo.create({
          userId: USER,
          planId: PLAN_ID,
          status: SubscriptionStatus.ACTIVE,
          startsAt: new Date(),
          expiresAt: new Date(Date.now() + 5 * DAY_MS),
          autoRenew: true,
          renewCardId: card.id,
        }),
      );
      const newer = await repo.save(
        repo.create({
          userId: USER,
          planId: PLAN_ID,
          status: SubscriptionStatus.ACTIVE,
          startsAt: older.expiresAt,
          expiresAt: new Date(Date.now() + 35 * DAY_MS),
        }),
      );

      const dto = await subscriptions.setAutoRenew(USER, true, card.id);

      // Eng kech tugaydigan faol qator tanlanadi.
      expect(dto.id).toBe(newer.id);
      expect((await repo.findOneByOrFail({ id: older.id })).autoRenew).toBe(false);
      expect(await repo.count({ where: { userId: USER, autoRenew: true } })).toBe(1);
    });

    dbIt('obunasi yo`q odamga 404', async () => {
      await expect(subscriptions.setAutoRenew(USER, false, null)).rejects.toThrow(
        'subscription.not_found',
      );
    });
  });

  dbIt('eslatma faqat belgilangan kunda ketadi', async () => {
    const reminderDay = new Date(Date.now() + 3 * DAY_MS);
    await expiredAutoSub({ expiresAt: reminderDay });

    const result = await renewal.runDailyScan();

    expect(result.reminders).toBe(1);
    expect((notifications.add as jest.Mock).mock.calls[0][1]).toMatchObject({
      code: 'SUBSCRIPTION_RENEW_SOON',
      userId: USER,
      vars: expect.objectContaining({ days: 3, amount: 49_000 }),
    });
  });
});
