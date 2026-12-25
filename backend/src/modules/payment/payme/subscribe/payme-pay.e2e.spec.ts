import { randomBytes } from 'crypto';
import { DataSource, QueryFailedError } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { PaymeOrderType } from '../payme-order-type.enum';
import { CardTokenCipher } from './card-token.cipher';
import { PaymeCard } from './payme-card.entity';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { PaymeCardsService } from './payme-cards.service';
import { PaymePayService } from './payme-pay.service';
import { PaymeReceipt } from './payme-receipt.entity';
import { PaymeReceiptState } from './payme-subscribe.constants';
import { PaymeSubscribeClient } from './payme-subscribe.client';

loadEnv();

/**
 * Saqlangan karta bilan to'lov — **haqiqiy bazada**.
 *
 * Nega mock yetmaydi:
 * - takroriy to'lovdan himoya `Not(CANCELLED)` sharti bilan SQL so'rovga
 *   tayanadi — mock'da u shunchaki obyekt bo'lib qoladi va sharti
 *   tekshirilmaydi;
 * - `UQ_payme_receipts_receipt` bir chekni ikki marta yozishdan
 *   saqlaydi (ya'ni bir to'lovda buyurtma ikki marta faollashmaydi);
 * - entity ustun defaultlari (`isFulfilled`) faqat bazada bor.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const USERS = {
  main: '00000000-0000-4000-8000-0000001798a1',
  other: '00000000-0000-4000-8000-0000001798a2',
};
const IDS = Object.values(USERS);
const ORDERS = {
  first: '00000000-0000-4000-8000-0000001798b1',
  second: '00000000-0000-4000-8000-0000001798b2',
};

const KEK = randomBytes(32).toString('base64');

const ORDER_INFO = {
  amountSom: 49_000,
  title: 'Gold 1 oy',
  fiscal: undefined,
};

/**
 * `PaymeCardsService` uchun obuna servisi — **haqiqiy metodlar**,
 * prototipdan olinadi va `dataSource` bilan bog'lanadi.
 *
 * Shunday qilingani: karta o'chirilganda/asosiysi almashganda
 * `autoRenew` bayrog'i bilan nima bo'lishi aynan shu metodlarda
 * yozilgan, mock esa ularni sinamasdi. Butun `SubscriptionsService`
 * ni qurish uchun esa o'nlab bog'liqlik kerak bo'lardi.
 */
function autoRenewOps(dataSource: DataSource): SubscriptionsService {
  return {
    dataSource,
    moveAutoRenewCard: SubscriptionsService.prototype.moveAutoRenewCard,
    disableAutoRenewForCard: SubscriptionsService.prototype.disableAutoRenewForCard,
  } as unknown as SubscriptionsService;
}

describe('Saqlangan karta bilan to‘lov (baza bilan)', () => {
  let dataSource: DataSource;
  let service: PaymePayService;
  let cards: PaymeCardsService;
  let client: jest.Mocked<PaymeSubscribeClient>;
  let orders: { markPaid: jest.Mock; ensureAcorns: jest.Mock; resolveOwnedPendingOrder: jest.Mock };
  let subs: { setAutoRenew: jest.Mock };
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

    for (const [index, id] of IDS.entries()) {
      await dataSource.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
         VALUES ($1, $2, $3, 'USER', true, now(), now())
         ON CONFLICT (id) DO NOTHING`,
        [id, `+99800001798${index}`, `To'lov sinov ${index}`],
      );
    }
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [IDS]);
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
        pay_time: 1_700_000_000_000,
        cancel_time: 0,
      })),
      receiptsCheck: jest.fn().mockResolvedValue(PaymeReceiptState.PAID),
      publicConfig: { merchantId: 'kassa', apiUrl: 'https://checkout.test.paycom.uz/api' },
    } as unknown as jest.Mocked<PaymeSubscribeClient>;

    cards = new PaymeCardsService(
      dataSource.getRepository(PaymeCard),
      cipher,
      client,
      dataSource,
      autoRenewOps(dataSource),
    );
    card = await cards.register(USERS.main, 'tok-1');

    orders = {
      resolveOwnedPendingOrder: jest.fn().mockResolvedValue(ORDER_INFO),
      markPaid: jest.fn(),
      ensureAcorns: jest.fn(),
    };
    // `setAutoRenew` ning o'zi haqiqiy bazani talab qiladi (tarif,
    // obuna qatori, karta) — bu yerda u **chaqirilganini** va
    // qanday argument bilan chaqirilganini tekshiramiz; qoidalar
    // `auto-renew-card.spec.ts` da.
    subs = { setAutoRenew: jest.fn() };

    service = new PaymePayService(
      dataSource.getRepository(PaymeReceipt),
      cards,
      client,
      orders as never,
      subs as never,
      { add: jest.fn() } as unknown as Queue,
    );
  });

  async function cleanup(): Promise<void> {
    await dataSource.query('DELETE FROM payme_receipts WHERE "userId" = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM payme_cards WHERE "userId" = ANY($1)', [IDS]);
  }

  const dbIt = (name: string, fn: () => Promise<void>) =>
    it(name, async () => {
      if (!available) return;
      await fn();
    });

  const dto = { type: PaymeOrderType.SUBSCRIPTION, orderId: ORDERS.first };

  dbIt('to`lov chek yozuvini qoldiradi', async () => {
    const result = await service.pay(USERS.main, dto);

    expect(result).toMatchObject({ receiptId: 'chek-1', isPaid: true, isPending: false });
    const [row] = await dataSource.query('SELECT * FROM payme_receipts WHERE "receiptId" = $1', [
      'chek-1',
    ]);
    expect(row).toMatchObject({
      orderType: 'subscription',
      orderId: ORDERS.first,
      userId: USERS.main,
      cardId: card.id,
      amount: 4_900_000,
      state: PaymeReceiptState.PAID,
      isFulfilled: true,
    });
  });

  dbIt('takroriy so`rov ikkinchi chek yaratmaydi', async () => {
    // Pul ikki marta yechilmasligi — eng qimmat xato.
    await service.pay(USERS.main, dto);
    const second = await service.pay(USERS.main, dto);

    expect(second.receiptId).toBe('chek-1');
    expect(client.receiptsCreate).toHaveBeenCalledTimes(1);
    expect(client.receiptsPay).toHaveBeenCalledTimes(1);
    const [row] = await dataSource.query(
      'SELECT COUNT(*)::int AS n FROM payme_receipts WHERE "orderId" = $1',
      [ORDERS.first],
    );
    expect(row.n).toBe(1);
  });

  dbIt('oraliq holatda qolgan chek qayta ishlatiladi, yangisi yaratilmaydi', async () => {
    (client.receiptsPay as jest.Mock).mockResolvedValue({
      _id: 'chek-1',
      state: PaymeReceiptState.DEBITING,
    });
    const first = await service.pay(USERS.main, dto);
    expect(first).toMatchObject({ isPaid: false, isPending: true });

    // Ikkinchi urinishda Payme "to'landi" deydi.
    (client.receiptsCheck as jest.Mock).mockResolvedValue(PaymeReceiptState.PAID);
    const second = await service.pay(USERS.main, dto);

    expect(second).toMatchObject({ receiptId: 'chek-1', isPaid: true });
    expect(client.receiptsCreate).toHaveBeenCalledTimes(1);
    expect(orders.markPaid).toHaveBeenCalledTimes(1);
  });

  dbIt('bekor qilingan chekdan keyin yangi chek yaratiladi', async () => {
    (client.receiptsPay as jest.Mock).mockResolvedValue({
      _id: 'chek-1',
      state: PaymeReceiptState.CANCELLED,
    });
    await expect(service.pay(USERS.main, dto)).rejects.toMatchObject({ status: 402 });

    // Foydalanuvchi qayta urinadi — eski bekor chek to'sqinlik qilmasligi kerak.
    (client.receiptsPay as jest.Mock).mockResolvedValue({
      _id: 'chek-2',
      state: PaymeReceiptState.PAID,
    });
    const retry = await service.pay(USERS.main, dto);

    expect(retry).toMatchObject({ receiptId: 'chek-2', isPaid: true });
    expect(client.receiptsCreate).toHaveBeenCalledTimes(2);
  });

  dbIt('parallel ikki to`lov so`rovi kartadan BIR MARTA yechadi', async () => {
    // Eng qimmat xato: ilova tugmani ikki marta bossa yoki so'rovni
    // qayta yuborsa. Himoya `UQ_payme_receipts_live_order` cheklovida —
    // "o'qib, keyin yozish" tekshiruvi poygani ushlamaydi.
    //
    // Poyga **deterministik** takrorlanadi: `receipts.create` ikkala
    // so'rov ham unga yetib kelguncha ushlab turiladi, ya'ni ikkisi
    // ham "chek yo'q" deb o'qib bo'lgan va hech biri hali yozmagan
    // bo'ladi. Shundan keyin ikkisi ham yozishga uriniladi.
    let release = (): void => undefined;
    const barrier = new Promise<void>((resolve) => {
      release = resolve;
    });
    let entered = 0;
    (client.receiptsCreate as jest.Mock).mockImplementation(async () => {
      receiptCounter += 1;
      const id = `chek-${receiptCounter}`;
      entered += 1;
      if (entered === 2) {
        release();
      }
      await barrier;
      return { _id: id, state: PaymeReceiptState.CREATED };
    });

    const [first, second] = await Promise.allSettled([
      service.pay(USERS.main, dto),
      service.pay(USERS.main, dto),
    ]);

    expect(entered).toBe(2);
    expect(first.status).toBe('fulfilled');
    expect(second.status).toBe('fulfilled');
    // Chek Payme tomonida ikki marta yaratildi (biri to'lanmagan holda
    // qoladi — zarari yo'q), lekin **to'lov faqat bitta**. Shu yagona
    // kafolat muhim: pul ikki marta yechilmaydi.
    expect(client.receiptsPay).toHaveBeenCalledTimes(1);

    // `markPaid` ikki marta chaqirilishi mumkin: mag'lub so'rov
    // g'olibning chekini davom ettirganda u hali faollashtirib
    // ulgurmagan bo'ladi. Bu xavfsiz — `activateByProvider` va
    // `markPaidByProvider` `pessimistic_write` ostida qayta o'qiydi va
    // allaqachon faol buyurtmani ikkinchi marta uzaytirmaydi. Muhimi —
    // hammasi **ayni shu** buyurtma bo'yicha bo'lishi.
    for (const call of orders.markPaid.mock.calls) {
      expect(call).toEqual([PaymeOrderType.SUBSCRIPTION, ORDERS.first, expect.any(String)]);
    }

    const [row] = await dataSource.query(
      `SELECT COUNT(*)::int AS n FROM payme_receipts
        WHERE "orderId" = $1 AND state <> 50 AND deleted_at IS NULL`,
      [ORDERS.first],
    );
    expect(row.n).toBe(1);
  });

  dbIt('baza bir buyurtmaga ikkinchi tirik chek yozishga yo`l bermaydi', async () => {
    await service.pay(USERS.main, dto);

    await expect(
      dataSource.query(
        `INSERT INTO payme_receipts ("receiptId", "orderType", "orderId", "userId", amount, state)
         VALUES ('chek-boshqa', 'subscription', $1, $2, 1, 0)`,
        [ORDERS.first, USERS.main],
      ),
    ).rejects.toThrow(/UQ_payme_receipts_live_order/);
  });

  dbIt('bekor qilingan chek yangi chekka to`sqinlik qilmaydi', async () => {
    // Partial indeks `state <> 50` — bekor qilingan chek yo'lni band
    // qilmaydi, aks holda rad etilgan to'lovdan keyin qayta urinib
    // bo'lmasdi.
    await dataSource.query(
      `INSERT INTO payme_receipts ("receiptId", "orderType", "orderId", "userId", amount, state)
       VALUES ('chek-eski', 'subscription', $1, $2, 1, 50)`,
      [ORDERS.first, USERS.main],
    );

    await expect(service.pay(USERS.main, dto)).resolves.toMatchObject({ isPaid: true });
  });

  dbIt('javobi yo`qolgan chek bo`yicha qayta urinadi', async () => {
    (client.receiptsPay as jest.Mock).mockRejectedValueOnce(new Error('timeout'));
    const first = await service.pay(USERS.main, dto);
    expect(first).toMatchObject({ isPaid: false, isPending: true });

    // Foydalanuvchi qayta bosadi: yangi chek yaratilmaydi, **o'sha**
    // chek bo'yicha to'lov qayta urinadi.
    (client.receiptsCheck as jest.Mock).mockResolvedValue(PaymeReceiptState.CREATED);
    const second = await service.pay(USERS.main, dto);

    expect(second).toMatchObject({ receiptId: 'chek-1', isPaid: true });
    expect(client.receiptsCreate).toHaveBeenCalledTimes(1);
    expect(client.receiptsPay).toHaveBeenCalledTimes(2);
  });

  dbIt('baza bir chekni ikki marta yozishga yo`l bermaydi', async () => {
    await service.pay(USERS.main, dto);

    await expect(
      dataSource.query(
        `INSERT INTO payme_receipts ("receiptId", "orderType", "orderId", "userId", amount, state)
         VALUES ('chek-1', 'subscription', $1, $2, 1, 4)`,
        [ORDERS.second, USERS.main],
      ),
    ).rejects.toThrow(/UQ_payme_receipts_receipt/);
  });

  dbIt('har foydalanuvchi o`z buyurtmasiga o`z chekini oladi', async () => {
    // Bir buyurtma faqat bitta egaga tegishli (`resolveOwnedPendingOrder`
    // shuni tekshiradi), shuning uchun ikki foydalanuvchi **turli**
    // buyurtmalarni to'laydi va cheklar aralashmaydi.
    await service.pay(USERS.main, dto);

    await cards.register(USERS.other, 'tok-2');
    const theirs = await service.pay(USERS.other, {
      type: PaymeOrderType.SUBSCRIPTION,
      orderId: ORDERS.second,
    });

    expect(theirs.receiptId).toBe('chek-2');
    expect(client.receiptsCreate).toHaveBeenCalledTimes(2);

    const [row] = await dataSource.query(
      'SELECT "userId" FROM payme_receipts WHERE "receiptId" = $1',
      ['chek-2'],
    );
    expect(row.userId).toBe(USERS.other);
  });

  dbIt('karta o`chirilsa chek yozuvi qoladi (cardId null bo`ladi)', async () => {
    // Moliyaviy yozuv kartadan uzoq yashashi kerak.
    await service.pay(USERS.main, dto);
    await dataSource.query('DELETE FROM payme_cards WHERE id = $1', [card.id]);

    const [row] = await dataSource.query(
      'SELECT "cardId" FROM payme_receipts WHERE "receiptId" = $1',
      ['chek-1'],
    );
    expect(row.cardId).toBeNull();
  });

  dbIt('navbatdagi ish tugallanmagan chekni yakunlaydi', async () => {
    (client.receiptsPay as jest.Mock).mockRejectedValue(new Error('timeout'));
    const result = await service.pay(USERS.main, dto).catch((e) => e);
    expect(result).toMatchObject({ isPaid: false, isPending: true });
    expect(orders.markPaid).not.toHaveBeenCalled();

    await service.settleByReceiptId('chek-1');

    const [row] = await dataSource.query(
      'SELECT "isFulfilled", state FROM payme_receipts WHERE "receiptId" = $1',
      ['chek-1'],
    );
    expect(row.isFulfilled).toBe(true);
    expect(orders.markPaid).toHaveBeenCalledTimes(1);
  });

  dbIt('tiklash tugallanmagan cheklarni yakunlaydi', async () => {
    (client.receiptsPay as jest.Mock).mockResolvedValue({
      _id: 'chek-1',
      state: PaymeReceiptState.DEBITING,
    });
    await service.pay(USERS.main, dto);

    await expect(service.restoreUserReceipts(USERS.main)).resolves.toBe(1);
    // Ikkinchi chaqiruvda tiklanadigan chek qolmaydi (idempotent).
    await expect(service.restoreUserReceipts(USERS.main)).resolves.toBe(0);
  });

  dbIt('tiklash boshqa foydalanuvchining chekiga tegmaydi', async () => {
    (client.receiptsPay as jest.Mock).mockResolvedValue({
      _id: 'chek-1',
      state: PaymeReceiptState.DEBITING,
    });
    await service.pay(USERS.main, dto);

    await expect(service.restoreUserReceipts(USERS.other)).resolves.toBe(0);
  });

  dbIt('QueryFailedError turi to`g`ri aniqlanadi (unikallik xatosi)', async () => {
    // `isUniqueViolation` aynan shu shaklga tayanadi.
    const err = await dataSource
      .query(
        `INSERT INTO payme_receipts ("receiptId", "orderType", "orderId", "userId", amount, state)
         VALUES ('chek-x', 'subscription', $1, $2, 1, 4), ('chek-x', 'subscription', $1, $2, 1, 4)`,
        [ORDERS.first, USERS.main],
      )
      .catch((e) => e);

    expect(err).toBeInstanceOf(QueryFailedError);
    expect((err.driverError as { code: string }).code).toBe('23505');
  });
});
