import {
  BadRequestException,
  ForbiddenException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import { PaymeOrderType } from '../payme-order-type.enum';
import { PaymeCard } from './payme-card.entity';
import { PaymeCardsService } from './payme-cards.service';
import { PaymePayService } from './payme-pay.service';
import { PaymeReceipt } from './payme-receipt.entity';
import { PaymeReceiptState } from './payme-subscribe.constants';
import { QueryFailedError } from 'typeorm';
import { PaymeSubscribeClient, PaymeSubscribeError } from './payme-subscribe.client';
import { RECEIPT_POLL_JOB } from './payme-subscribe.queue';

/** PostgreSQL unikallik buzilishi — baza qaytaradigan ko'rinishda. */
function uniqueViolation(constraint: string): QueryFailedError {
  return new QueryFailedError('INSERT', [], { code: '23505', constraint } as unknown as Error);
}

const USER = 'foydalanuvchi-1';
const ORDER = 'buyurtma-1';
const CARD: PaymeCard = {
  id: 'karta-1',
  userId: USER,
  encryptedToken: 'enc(tok)',
  isRecurrent: true,
  isDefault: true,
} as PaymeCard;

/** Obuna buyurtmasi — 49 000 so'm, fiskal ma'lumoti bilan. */
/**
 * **Standart kartadan farqli** ikkinchi karta.
 *
 * Kerak, chunki `CARD` ayni paytda `findOwned`, `findDefault` **va**
 * chekning `cardId` si bo'lib turadi — ya'ni "chek kartasi
 * ishlatiladi, standart karta emas" degan qoidani u bilan
 * tekshirib bo'lmaydi: implementatsiya `findDefault` ga
 * o'zgartirilsa ham test o'tib ketardi.
 */
const OTHER_CARD: PaymeCard = {
  id: 'karta-2',
  userId: USER,
  encryptedToken: 'enc(tok2)',
  isRecurrent: true,
  isDefault: false,
} as PaymeCard;

const ORDER_INFO = {
  amountSom: 49_000,
  title: 'Gold 1 oy',
  fiscal: {
    title: 'Gold 1 oy',
    mxikCode: '10305001001000000',
    packageCode: '1512345',
    vatPercent: 0,
  },
};

function build(over: { order?: unknown } = {}) {
  const receiptRows: PaymeReceipt[] = [];

  const receipts = {
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    create: jest.fn((input: Partial<PaymeReceipt>) => ({ ...input }) as PaymeReceipt),
    save: jest.fn(async (row: PaymeReceipt) => {
      receiptRows.push(row);
      return row;
    }),
  } as unknown as jest.Mocked<Repository<PaymeReceipt>>;

  const cards = {
    enabled: true,
    findOwned: jest.fn().mockResolvedValue(CARD),
    findDefault: jest.fn().mockResolvedValue(CARD),
    token: jest.fn().mockReturnValue('tok'),
    markUsed: jest.fn(),
  } as unknown as jest.Mocked<PaymeCardsService>;

  const client = {
    receiptsCreate: jest.fn().mockResolvedValue({ _id: 'chek-1', state: 0 }),
    receiptsPay: jest
      .fn()
      .mockResolvedValue({ _id: 'chek-1', state: PaymeReceiptState.PAID, pay_time: 123 }),
    receiptsCheck: jest.fn().mockResolvedValue(PaymeReceiptState.PAID),
  } as unknown as jest.Mocked<PaymeSubscribeClient>;

  const orders = {
    resolveOwnedPendingOrder: jest.fn().mockResolvedValue(over.order ?? ORDER_INFO),
    markPaid: jest.fn(),
    ensureAcorns: jest.fn(),
  } as never;

  const queue = { add: jest.fn() } as unknown as jest.Mocked<Queue>;

  // Avtomatik yangilash bayrog'i — bu yerda faqat **qaysi
  // argument bilan chaqirilgani** tekshiriladi; rozilik
  // qoidalarining o'zi `SubscriptionsService.enableAutoRenewAfterPayment`
  // da va `auto-renew-card.spec.ts` da.
  const subscriptions = {
    enableAutoRenewAfterPayment: jest.fn().mockResolvedValue(true),
  } as never;

  const service = new PaymePayService(receipts, cards, client, orders, subscriptions, queue);
  return {
    service,
    receipts,
    receiptRows,
    cards,
    client,
    orders: orders as any,
    subscriptions: subscriptions as unknown as { enableAutoRenewAfterPayment: jest.Mock },
    queue,
  };
}

const dto = { type: PaymeOrderType.SUBSCRIPTION, orderId: ORDER };

describe('PaymePayService', () => {
  let logError: jest.SpyInstance;
  let logWarn: jest.SpyInstance;

  beforeEach(() => {
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    logWarn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    logError.mockRestore();
    logWarn.mockRestore();
  });

  describe('karta tanlash', () => {
    it('`cardId` berilmasa standart karta ishlatiladi', async () => {
      const { service, cards } = build();
      await service.pay(USER, dto);
      expect(cards.findDefault).toHaveBeenCalledWith(USER);
      expect(cards.findOwned).not.toHaveBeenCalled();
    });

    it('`cardId` berilsa egalik tekshiriladi', async () => {
      const { service, cards } = build();
      await service.pay(USER, { ...dto, cardId: 'karta-9' });
      expect(cards.findOwned).toHaveBeenCalledWith(USER, 'karta-9');
    });

    it("saqlangan karta yo'q bo'lsa aniq kod bilan 400", async () => {
      const { service, cards, client } = build();
      (cards.findDefault as jest.Mock).mockResolvedValue(null);

      const err = await service.pay(USER, dto).catch((e) => e);
      expect(err).toBeInstanceOf(BadRequestException);
      expect(err.getResponse()).toMatchObject({ code: 'PAYME_CARD_REQUIRED' });
      expect(client.receiptsCreate).not.toHaveBeenCalled();
    });

    it("takroriy to'lovga yopiq karta bilan chek yaratilmaydi", async () => {
      const { service, cards, client } = build();
      (cards.findDefault as jest.Mock).mockResolvedValue({ ...CARD, isRecurrent: false });

      const err = await service.pay(USER, dto).catch((e) => e);
      expect(err.getResponse()).toMatchObject({ code: 'PAYME_CARD_NOT_RECURRENT' });
      expect(client.receiptsCreate).not.toHaveBeenCalled();
    });
  });

  describe('chek yaratish', () => {
    it("summa **serverdan** olinadi va tiyinga o'giriladi", async () => {
      // Mijoz summa yubormaydi — aks holda arzon to'lab qo'yardi.
      const { service, client } = build();
      await service.pay(USER, dto);

      expect(client.receiptsCreate).toHaveBeenCalledWith(
        expect.objectContaining({ amountTiyin: 4_900_000 }),
      );
    });

    it('account maydonlari Merchant API yo`li bilan bir xil', async () => {
      const { service, client } = build();
      await service.pay(USER, dto);

      expect(client.receiptsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          account: { order_id: ORDER, type: PaymeOrderType.SUBSCRIPTION },
          description: 'Gold 1 oy',
        }),
      );
    });

    it('fiskal element buyurtmadan quriladi', async () => {
      const { service, client } = build();
      await service.pay(USER, dto);

      expect((client.receiptsCreate as jest.Mock).mock.calls[0][0].items).toEqual([
        {
          title: 'Gold 1 oy',
          price: 4_900_000,
          count: 1,
          code: '10305001001000000',
          package_code: '1512345',
          vat_percent: 0,
        },
      ]);
    });

    it("fiskal ma'lumot bo'lmasa `items` yuborilmaydi", async () => {
      const { service, client } = build({ order: { ...ORDER_INFO, fiscal: undefined } });
      await service.pay(USER, dto);
      expect((client.receiptsCreate as jest.Mock).mock.calls[0][0].items).toBeUndefined();
    });

    it('buyurtma egasi emas — chek yaratilmaydi', async () => {
      const { service, client, orders } = build();
      orders.resolveOwnedPendingOrder.mockRejectedValue(
        new ForbiddenException('payme.order_not_found'),
      );

      await expect(service.pay(USER, dto)).rejects.toThrow(ForbiddenException);
      expect(client.receiptsCreate).not.toHaveBeenCalled();
    });
  });

  describe('tartib', () => {
    it("holat so'rash ishi to'lovdan OLDIN navbatga qo'yiladi", async () => {
      // Sug'urta: shundan keyingi har qanday nosozlik tuzatiladi.
      const calls: string[] = [];
      const { service, client, queue } = build();
      (queue.add as jest.Mock).mockImplementation(async () => {
        calls.push('navbat');
        return {} as never;
      });
      (client.receiptsPay as jest.Mock).mockImplementation(async () => {
        calls.push('pay');
        return { _id: 'chek-1', state: PaymeReceiptState.PAID };
      });

      await service.pay(USER, dto);
      expect(calls).toEqual(['navbat', 'pay']);
    });

    it("ish id'sida `:` bo'lmaydi (BullMQ taqiqlaydi)", async () => {
      const { service, queue } = build();
      await service.pay(USER, dto);

      const options = (queue.add as jest.Mock).mock.calls[0][2];
      expect(options.jobId).toBe(`${RECEIPT_POLL_JOB}-chek-1`);
      expect(options.jobId).not.toContain(':');
    });

    it("navbat yiqilsa to'lov davom etadi", async () => {
      const { service, queue, orders } = build();
      (queue.add as jest.Mock).mockRejectedValue(new Error('redis yo`q'));

      const result = await service.pay(USER, dto);
      expect(result.isPaid).toBe(true);
      expect(orders.markPaid).toHaveBeenCalled();
    });
  });

  describe("to'lov natijasi", () => {
    it("to'langanda buyurtma faollashadi va yong'oq kafolatlanadi", async () => {
      const { service, orders, cards, receiptRows } = build();

      const result = await service.pay(USER, dto);

      expect(orders.markPaid).toHaveBeenCalledWith(PaymeOrderType.SUBSCRIPTION, ORDER, 'chek-1');
      expect(orders.ensureAcorns).toHaveBeenCalledWith(PaymeOrderType.SUBSCRIPTION, ORDER, USER);
      expect(cards.markUsed).toHaveBeenCalledWith(CARD);
      expect(receiptRows.at(-1)?.isFulfilled).toBe(true);
      expect(result).toMatchObject({ receiptId: 'chek-1', isPaid: true, isPending: false });
    });

    it('Payme rad etsa haqiqiy holat so`raladi, o`ylab topilmaydi', async () => {
      // Xato kodlari hujjatda yo'q, ya'ni "xato = pul yechilmagan"
      // degan xulosa asossiz. Chekni o'zimiz CANCELLED deb belgilasak,
      // u navbat va tiklash ro'yxatidan chiqib ketardi.
      const { service, client, receiptRows, orders } = build();
      (client.receiptsPay as jest.Mock).mockRejectedValue(
        new PaymeSubscribeError(-31630, 'Mablag` yetarli emas', 'receipts.pay'),
      );
      (client.receiptsCheck as jest.Mock).mockResolvedValue(PaymeReceiptState.CANCELLED);

      const err = await service.pay(USER, dto).catch((e) => e);

      expect(client.receiptsCheck).toHaveBeenCalledWith('chek-1');
      expect(err.getStatus()).toBe(402);
      expect(err.getResponse()).toMatchObject({ code: 'PAYME_PAYMENT_DECLINED' });
      expect(receiptRows.at(-1)).toMatchObject({ failure: 'Mablag` yetarli emas' });
      expect(orders.markPaid).not.toHaveBeenCalled();
    });

    it('xatodan keyin chek to`langan bo`lsa — buyurtma faollashadi', async () => {
      // Eng xavfli holat: Payme xato qaytardi, lekin pul yechilgan.
      const { service, client, orders } = build();
      (client.receiptsPay as jest.Mock).mockRejectedValue(
        new PaymeSubscribeError(-1, 'noma`lum xato', 'receipts.pay'),
      );
      (client.receiptsCheck as jest.Mock).mockResolvedValue(PaymeReceiptState.PAID);

      const result = await service.pay(USER, dto);

      expect(result.isPaid).toBe(true);
      expect(orders.markPaid).toHaveBeenCalled();
    });

    it('xatodan keyin holat aniqlanmasa — kutilmoqda, 402 emas', async () => {
      const { service, client } = build();
      (client.receiptsPay as jest.Mock).mockRejectedValue(
        new PaymeSubscribeError(-1, 'noma`lum', 'receipts.pay'),
      );
      (client.receiptsCheck as jest.Mock).mockRejectedValue(
        new ServiceUnavailableException('payme.unavailable'),
      );

      const result = await service.pay(USER, dto);
      expect(result).toMatchObject({ isPaid: false, isPending: true });
    });

    it('karta tokeni ochilmasa — "pul yechildi" deb aytilmaydi', async () => {
      // Lokal muammo (kalit almashtirilgan): Payme'ga hech narsa
      // yuborilmagan, shuning uchun "kutilmoqda" yolg'on bo'lardi.
      const { service, cards, client } = build();
      (cards.token as jest.Mock).mockImplementation(() => {
        throw new Error('payme.card_token_corrupt');
      });

      await expect(service.pay(USER, dto)).rejects.toThrow('payme.card_token_corrupt');
      expect(client.receiptsPay).not.toHaveBeenCalled();
    });

    it("karta saqlash o'chiq bo'lsa Payme'ga chiqmaydi", async () => {
      const { service, cards, client } = build();
      (cards as unknown as { enabled: boolean }).enabled = false;

      await expect(service.pay(USER, dto)).rejects.toThrow(ServiceUnavailableException);
      expect(client.receiptsCreate).not.toHaveBeenCalled();
    });

    it('chek bekor holatda qaytsa 402', async () => {
      const { service, client } = build();
      (client.receiptsPay as jest.Mock).mockResolvedValue({
        _id: 'chek-1',
        state: PaymeReceiptState.CANCELLED,
      });

      const err = await service.pay(USER, dto).catch((e) => e);
      expect(err.getStatus()).toBe(402);
    });

    it("javob yo'qolsa XATO BERILMAYDI — pul yechilgan bo'lishi mumkin", async () => {
      // Eng muhim holat: timeout. "To'lov amalga oshmadi" deyish
      // yolg'on bo'lardi va foydalanuvchi ikkinchi marta to'lardi.
      const { service, client, receiptRows, orders } = build();
      (client.receiptsPay as jest.Mock).mockRejectedValue(
        new ServiceUnavailableException('payme.unavailable'),
      );

      const result = await service.pay(USER, dto);

      expect(result).toMatchObject({ isPaid: false, isPending: true });
      expect(receiptRows.at(-1)?.failure).toBe('javob olinmadi');
      expect(orders.markPaid).not.toHaveBeenCalled();
    });

    it('oraliq holatda kutilmoqda deb qaytadi, faollashtirilmaydi', async () => {
      const { service, client, orders } = build();
      (client.receiptsPay as jest.Mock).mockResolvedValue({
        _id: 'chek-1',
        state: PaymeReceiptState.DEBITING,
      });

      const result = await service.pay(USER, dto);
      expect(result).toMatchObject({ isPaid: false, isPending: true, state: 2 });
      expect(orders.markPaid).not.toHaveBeenCalled();
    });

    it("to'langan-u faollashtirish yiqilsa — 'kutilmoqda', xato emas", async () => {
      const { service, orders } = build();
      orders.markPaid.mockRejectedValue(new Error('baza uzildi'));

      const result = await service.pay(USER, dto);

      expect(result).toMatchObject({ isPaid: false, isPending: true });
      expect(logError).toHaveBeenCalled();
    });
  });

  describe('takroriy so`rov', () => {
    it("mavjud chek bo'lsa yangi chek yaratilmaydi", async () => {
      // Aks holda bitta buyurtma uchun ikki marta pul yechilardi.
      const { service, receipts, client } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue({
        receiptId: 'chek-1',
        orderType: PaymeOrderType.SUBSCRIPTION,
        orderId: ORDER,
        userId: USER,
        state: PaymeReceiptState.DEBITING,
        isFulfilled: false,
      } as PaymeReceipt);

      await service.pay(USER, dto);

      expect(client.receiptsCreate).not.toHaveBeenCalled();
      expect(client.receiptsPay).not.toHaveBeenCalled();
      expect(client.receiptsCheck).toHaveBeenCalledWith('chek-1');
    });

    it("faollashtirilgan chek Payme'ga qayta so'rov yubormaydi", async () => {
      const { service, receipts, client } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue({
        receiptId: 'chek-1',
        state: PaymeReceiptState.PAID,
        isFulfilled: true,
      } as PaymeReceipt);

      const result = await service.pay(USER, dto);

      expect(result).toMatchObject({ isPaid: true, isPending: false });
      expect(client.receiptsCheck).not.toHaveBeenCalled();
    });

    it("parallel so'rov ikkinchi marta PUL YECHMAYDI", async () => {
      // "O'qib, keyin yozish" tekshiruvi poygani ushlamaydi — hakam
      // `UQ_payme_receipts_live_order` cheklovi. Muhimi: to'xtash
      // `receipts.pay` dan OLDIN bo'ladi.
      const { service, receipts, client } = build();
      const winner = {
        receiptId: 'chek-g',
        orderType: dto.type,
        orderId: ORDER,
        userId: USER,
        state: PaymeReceiptState.PAID,
        isFulfilled: true,
      } as PaymeReceipt;
      (receipts.save as jest.Mock).mockRejectedValueOnce(
        uniqueViolation('UQ_payme_receipts_live_order'),
      );
      (receipts.findOne as jest.Mock).mockResolvedValueOnce(null).mockResolvedValueOnce(winner);

      const result = await service.pay(USER, dto);

      expect(result).toMatchObject({ receiptId: 'chek-g', isPaid: true });
      expect(client.receiptsPay).not.toHaveBeenCalled();
    });

    it('boshqa baza xatosi yashirilmaydi', async () => {
      const { service, receipts } = build();
      (receipts.save as jest.Mock).mockRejectedValue(uniqueViolation('UQ_boshqa'));
      await expect(service.pay(USER, dto)).rejects.toThrow(QueryFailedError);
    });

    it("javobi yo'qolgan chek bo'yicha QAYTA urinadi (abadiy kutib qolmaydi)", async () => {
      // Chek `CREATED` da qolgan — to'lov urinishi Payme'ga yetmagan.
      // Bir chekni ikki marta to'lab bo'lmaydi, shuning uchun bu
      // xavfsiz; avtomatik yo'l esa hech qachon to'lamaydi.
      const { service, receipts, client, orders } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue({
        receiptId: 'chek-1',
        orderType: dto.type,
        orderId: ORDER,
        userId: USER,
        state: PaymeReceiptState.CREATED,
        isFulfilled: false,
      } as PaymeReceipt);
      (client.receiptsCheck as jest.Mock).mockResolvedValue(PaymeReceiptState.CREATED);

      const result = await service.pay(USER, dto);

      expect(client.receiptsPay).toHaveBeenCalledWith('chek-1', 'tok', expect.anything());
      expect(client.receiptsCreate).not.toHaveBeenCalled();
      expect(result.isPaid).toBe(true);
      expect(orders.markPaid).toHaveBeenCalled();
    });

    it("oraliq holatdagi chek bo'yicha qayta TO'LANMAYDI", async () => {
      // 1/2/3 — to'lov allaqachon yurib turibdi.
      const { service, receipts, client } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue({
        receiptId: 'chek-1',
        state: PaymeReceiptState.DEBITING,
        isFulfilled: false,
      } as PaymeReceipt);
      (client.receiptsCheck as jest.Mock).mockResolvedValue(PaymeReceiptState.DEBITING);

      const result = await service.pay(USER, dto);

      expect(client.receiptsPay).not.toHaveBeenCalled();
      expect(result).toMatchObject({ isPaid: false, isPending: true });
    });

    it("takroriy so'rovda faollashtirish yiqilsa 500 emas, 'kutilmoqda'", async () => {
      const { service, receipts, orders } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue({
        receiptId: 'chek-1',
        orderType: dto.type,
        orderId: ORDER,
        userId: USER,
        state: PaymeReceiptState.DEBITING,
        isFulfilled: false,
      } as PaymeReceipt);
      orders.markPaid.mockRejectedValue(new Error('tarif ochirilgan'));

      const result = await service.pay(USER, dto);

      expect(result).toMatchObject({ isPaid: false, isPending: true });
      expect(logError).toHaveBeenCalled();
    });

    it('bekor qilingan chek qidirilmaydi (yangi chek yaratiladi)', async () => {
      const { service, receipts, client } = build();
      await service.pay(USER, dto);

      // `state: Not(CANCELLED)` — sharti so'rovda bo'lishi kerak.
      const where = (receipts.findOne as jest.Mock).mock.calls[0][0].where;
      expect(where).toMatchObject({ userId: USER, orderType: dto.type, orderId: ORDER });
      expect(where.state).toBeDefined();
      expect(client.receiptsCreate).toHaveBeenCalled();
    });
  });

  describe('settleByReceiptId (navbatdagi ish)', () => {
    const row = (over: Partial<PaymeReceipt> = {}) =>
      ({
        receiptId: 'chek-1',
        orderType: PaymeOrderType.SUBSCRIPTION,
        orderId: ORDER,
        userId: USER,
        state: PaymeReceiptState.DEBITING,
        isFulfilled: false,
        ...over,
      }) as PaymeReceipt;

    it("to'langan bo'lsa buyurtmani faollashtiradi", async () => {
      const { service, receipts, orders } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue(row());

      await service.settleByReceiptId('chek-1');
      expect(orders.markPaid).toHaveBeenCalled();
    });

    it("hali oraliq holatda bo'lsa xato tashlaydi (qayta urinish uchun)", async () => {
      const { service, receipts, client } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue(row());
      (client.receiptsCheck as jest.Mock).mockResolvedValue(PaymeReceiptState.CHECKING);

      await expect(service.settleByReceiptId('chek-1')).rejects.toThrow(/oraliq holatda/);
    });

    it("bekor qilingan chek qayta so'ralmaydi", async () => {
      const { service, receipts, client } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue(
        row({ state: PaymeReceiptState.CANCELLED }),
      );

      await service.settleByReceiptId('chek-1');
      expect(client.receiptsCheck).not.toHaveBeenCalled();
    });

    it("allaqachon faollashtirilgan chek qayta so'ralmaydi", async () => {
      const { service, receipts, client, orders } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue(row({ isFulfilled: true }));

      await service.settleByReceiptId('chek-1');
      expect(client.receiptsCheck).not.toHaveBeenCalled();
      expect(orders.markPaid).not.toHaveBeenCalled();
    });

    it('chek topilmasa jim qaytadi', async () => {
      const { service, receipts } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue(null);
      await expect(service.settleByReceiptId('yo`q')).resolves.toBeUndefined();
    });
  });

  /**
   * `autoRenew: true` — to'lov bilan birga avtomatik yangilashni
   * yoqish (mobil taklifi 2026-11-07 §2a).
   *
   * Ilgari ilova ikki qadam qilardi: `pay`, keyin to'lov
   * tasdiqlangach `PATCH /subscriptions/me/auto-renew`. To'lov
   * `isPending` bo'lib qolsa va foydalanuvchi ekrandan chiqib
   * ketsa, ikkinchi qadam bajarilmasdan qolardi: pul yechiladi,
   * avtomatik yangilash esa yoqilmaydi.
   */
  describe('autoRenew', () => {
    const subRow = (over: Partial<PaymeReceipt> = {}) =>
      ({
        receiptId: 'chek-1',
        orderType: PaymeOrderType.SUBSCRIPTION,
        orderId: ORDER,
        userId: USER,
        cardId: CARD.id,
        state: PaymeReceiptState.DEBITING,
        isFulfilled: false,
        autoRenewRequested: true,
        ...over,
      }) as PaymeReceipt;

    it("so'ralsa bayroq shu to'lov kartasiga qo'yiladi", async () => {
      const { service, subscriptions } = build();

      await service.pay(USER, { ...dto, autoRenew: true });

      expect(subscriptions.enableAutoRenewAfterPayment).toHaveBeenCalledWith(USER, CARD.id);
    });

    it("so'ralmasa bayroqqa tegilmaydi", async () => {
      const { service, subscriptions } = build();

      await service.pay(USER, dto);

      expect(subscriptions.enableAutoRenewAfterPayment).not.toHaveBeenCalled();
    });

    /**
     * **Tartib ma'noli.** `setAutoRenew` bayroqni amal qilayotgan
     * **to'langan** obunaga qo'yadi (`findAutoRenewTarget`), ya'ni
     * `markPaid` dan oldin chaqirilsa obuna hali `PENDING` bo'lar,
     * mos qator topilmasdi va funksiya jimgina hech narsa
     * qilmasdi — soxta `setAutoRenew` esa baribir "o'tdi" derdi.
     */
    it('`markPaid` dan KEYIN chaqiriladi', async () => {
      const { service, subscriptions, orders } = build();

      await service.pay(USER, { ...dto, autoRenew: true });

      expect(subscriptions.enableAutoRenewAfterPayment.mock.invocationCallOrder[0]).toBeGreaterThan(
        orders.markPaid.mock.invocationCallOrder[0],
      );
    });

    /**
     * Niyat **chekda** saqlanadi: buyurtmani keyinroq fon ishi
     * faollashtirsa ham bayroq qo'yilishi kerak — aks holda bu
     * o'zgarish hal qilmoqchi bo'lgan holatning o'zi qolardi.
     */
    it("chekka yoziladi (fon ishi ham ko'rishi uchun)", async () => {
      const { service, receipts } = build();

      await service.pay(USER, { ...dto, autoRenew: true });

      expect((receipts.create as jest.Mock).mock.calls[0][0].autoRenewRequested).toBe(true);
    });

    it("so'ralmasa chekda `false`", async () => {
      const { service, receipts } = build();

      await service.pay(USER, dto);

      expect((receipts.create as jest.Mock).mock.calls[0][0].autoRenewRequested).toBe(false);
    });

    /** Shu testdagi yo'l — mobil aytgan "ekrandan chiqib ketdi" holati. */
    it('fon ishi chekni yakunlaganda ham bayroq qo‘yiladi', async () => {
      const { service, receipts, subscriptions } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue(subRow());

      await service.settleByReceiptId('chek-1');

      expect(subscriptions.enableAutoRenewAfterPayment).toHaveBeenCalledWith(USER, CARD.id);
    });

    /**
     * **Chek kartasi ishlatiladi, standart karta emas.** `CARD`
     * standart bo'lib turadi, chek esa `OTHER_CARD` ga ishora
     * qiladi — implementatsiya `findDefault` ga o'zgartirilsa test
     * yiqiladi.
     */
    it('standart karta emas, chekdagi karta olinadi', async () => {
      const { service, receipts, subscriptions, cards } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue(subRow({ cardId: OTHER_CARD.id }));

      await service.settleByReceiptId('chek-1');

      expect(cards.findDefault).not.toHaveBeenCalled();
      expect(subscriptions.enableAutoRenewAfterPayment).toHaveBeenCalledWith(USER, OTHER_CARD.id);
    });

    /**
     * **Takroriy so'rovda niyat qayta yoziladi.**
     * `autoRenewRequested` faqat chek yaratilganda yozilardi,
     * takroriy so'rov esa mavjud chekni davom ettiradi. Ya'ni
     * tugmachani o'chiq holda to'lab, keyin yoqib qayta bosgan
     * foydalanuvchiga bayroq qo'yilmasdi; yoqiq holda to'lab keyin
     * o'chirganidan esa keyingi davrda **pul yechilardi**.
     */
    it('takroriy so‘rov niyatni yoqadi', async () => {
      const { service, receipts, subscriptions } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue(
        subRow({ autoRenewRequested: false, state: PaymeReceiptState.CREATED }),
      );

      await service.pay(USER, { ...dto, autoRenew: true });

      expect(subscriptions.enableAutoRenewAfterPayment).toHaveBeenCalledWith(USER, CARD.id);
    });

    it('takroriy so‘rov niyatni o‘chiradi ham', async () => {
      const { service, receipts, subscriptions } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue(
        subRow({ autoRenewRequested: true, state: PaymeReceiptState.CREATED }),
      );

      await service.pay(USER, { ...dto, autoRenew: false });

      expect(subscriptions.enableAutoRenewAfterPayment).not.toHaveBeenCalled();
    });

    /**
     * Yakunlangan chekda niyat o'zgarmaydi: bayroq allaqachon
     * qo'yilgan va uni o'zgartirish
     * `PATCH /subscriptions/me/auto-renew` ning ishi.
     */
    it('yakunlangan chekda niyat o‘zgarmaydi', async () => {
      const { service, receipts } = build();
      const row = subRow({ isFulfilled: true, state: PaymeReceiptState.PAID });
      (receipts.findOne as jest.Mock).mockResolvedValue(row);

      await service.pay(USER, { ...dto, autoRenew: false });

      expect(row.autoRenewRequested).toBe(true);
    });

    /**
     * **Takroriy so'rovda boshqa karta bilan to'lansa chek
     * yangilanadi.** Birinchi urinishda limit yetmasa
     * foydalanuvchi boshqa karta beradi; chek eski kartani
     * ko'rsatib qolsa, moliyaviy yozuv pul kelmagan kartani
     * ko'rsatar va avtomatik yangilash ham o'sha — voz kechilgan —
     * kartaga bog'lanardi.
     *
     * Shart: chek hali **to'lanmagan** (`CREATED`), ya'ni
     * `resume` haqiqatan yangi karta bilan to'lovga o'tadi.
     */
    it('boshqa karta bilan to‘lansa chek kartasi yangilanadi', async () => {
      const { service, receipts, subscriptions, cards, client } = build();
      (cards.findOwned as jest.Mock).mockResolvedValue(OTHER_CARD);
      (client.receiptsCheck as jest.Mock).mockResolvedValue(PaymeReceiptState.CREATED);
      (receipts.findOne as jest.Mock).mockResolvedValue(
        subRow({ cardId: CARD.id, state: PaymeReceiptState.CREATED }),
      );

      await service.pay(USER, { ...dto, cardId: OTHER_CARD.id, autoRenew: true });

      expect(subscriptions.enableAutoRenewAfterPayment).toHaveBeenCalledWith(USER, OTHER_CARD.id);
    });

    /**
     * Teskari holat: chek **allaqachon to'langan** bo'lsa, pul
     * **birinchi** kartadan kelgan va keyingi yangilash ham
     * shundan bo'lishi kerak — foydalanuvchi takroriy so'rovda
     * boshqa karta bersa ham, u karta bu to'lovga aralashmagan.
     */
    it('to‘langan chekda esa birinchi karta qoladi', async () => {
      const { service, receipts, subscriptions, cards } = build();
      (cards.findOwned as jest.Mock).mockResolvedValue(OTHER_CARD);
      (receipts.findOne as jest.Mock).mockResolvedValue(subRow({ cardId: CARD.id }));

      await service.pay(USER, { ...dto, cardId: OTHER_CARD.id, autoRenew: true });

      expect(subscriptions.enableAutoRenewAfterPayment).toHaveBeenCalledWith(USER, CARD.id);
    });

    /**
     * Kitob xaridida yangilanadigan narsa yo'q. Jimgina e'tiborsiz
     * qoldirilsa ilova "yoqildi" deb ko'rsatardi.
     */
    it('kitob xaridida 400 qaytadi', async () => {
      const { service, client } = build();

      await expect(
        service.pay(USER, { type: PaymeOrderType.BOOK, orderId: ORDER, autoRenew: true }),
      ).rejects.toThrow(BadRequestException);
      // To'xtash **chek yaratilishidan oldin**: aks holda Payme'da
      // keraksiz chek qolib ketardi.
      expect(client.receiptsCreate).not.toHaveBeenCalled();
    });

    /** Ilova xatoni `code` bo'yicha ajratadi, matn bo'yicha emas. */
    it('xato `code` bilan keladi', async () => {
      const { service } = build();

      await expect(
        service.pay(USER, { type: PaymeOrderType.BOOK, orderId: ORDER, autoRenew: true }),
      ).rejects.toMatchObject({
        response: { code: 'PAYME_AUTO_RENEW_SUBSCRIPTION_ONLY' },
      });
    });

    it('kitob xaridi `autoRenew` siz esa ishlaydi', async () => {
      const { service, subscriptions } = build();

      await service.pay(USER, { type: PaymeOrderType.BOOK, orderId: ORDER });

      expect(subscriptions.enableAutoRenewAfterPayment).not.toHaveBeenCalled();
    });

    /**
     * **Bayroq yoqilmasa to'lov buzilmaydi.** Bu yerdagi nosozlik
     * xavfsiz tomon: keyin pul yechilmaydi va foydalanuvchi uni bir
     * bosishda yoqadi. Xato ko'tarilsa esa `fulfill` uzilib,
     * to'langan buyurtma faollashmasdan qolardi — pul ketgan,
     * obuna yo'q.
     */
    it('bayroq yoqilmasa ham buyurtma faollashadi', async () => {
      const { service, subscriptions, orders } = build();
      subscriptions.enableAutoRenewAfterPayment.mockRejectedValue(new Error('baza uzildi'));

      const res = await service.pay(USER, { ...dto, autoRenew: true });

      expect(orders.markPaid).toHaveBeenCalled();
      expect(res.isPaid).toBe(true);
    });

    /** Rad etilsa (karta yoki tanlov o'zgargan) — ogohlantirish. */
    it('yoqilmagani log‘ga tushadi', async () => {
      const { service, subscriptions } = build();
      subscriptions.enableAutoRenewAfterPayment.mockResolvedValue(false);

      await service.pay(USER, { ...dto, autoRenew: true });

      expect(logWarn).toHaveBeenCalledWith(
        expect.stringContaining('avtomatik yangilash yoqilmadi'),
      );
    });

    /**
     * Karta qatori butunlay o'chirilgan holat (`ON DELETE SET
     * NULL`) — yechib olinadigan karta yo'q.
     */
    it('kartasi yo‘q chekda bayroq qo‘yilmaydi', async () => {
      const { service, receipts, subscriptions } = build();
      (receipts.findOne as jest.Mock).mockResolvedValue(subRow({ cardId: null }));

      await service.settleByReceiptId('chek-1');

      expect(subscriptions.enableAutoRenewAfterPayment).not.toHaveBeenCalled();
    });
  });

  describe('restoreUserReceipts', () => {
    it('faollashtirilgan cheklar soni qaytadi', async () => {
      const { service, receipts } = build();
      (receipts.find as jest.Mock).mockResolvedValue([
        {
          receiptId: 'chek-1',
          orderType: dto.type,
          orderId: ORDER,
          userId: USER,
          state: 2,
          isFulfilled: false,
        },
      ]);

      await expect(service.restoreUserReceipts(USER)).resolves.toBe(1);
    });

    it("bittasidagi xato qolganlarini to'xtatmaydi", async () => {
      const { service, receipts, client } = build();
      (receipts.find as jest.Mock).mockResolvedValue([
        {
          receiptId: 'chek-1',
          orderType: dto.type,
          orderId: 'a',
          userId: USER,
          state: 2,
          isFulfilled: false,
        },
        {
          receiptId: 'chek-2',
          orderType: dto.type,
          orderId: 'b',
          userId: USER,
          state: 2,
          isFulfilled: false,
        },
      ]);
      (client.receiptsCheck as jest.Mock)
        .mockRejectedValueOnce(new Error('tarmoq'))
        .mockResolvedValueOnce(PaymeReceiptState.PAID);

      await expect(service.restoreUserReceipts(USER)).resolves.toBe(1);
      expect(logError).toHaveBeenCalled();
    });

    it("faqat shu foydalanuvchining tugallanmagan cheklari o'qiladi", async () => {
      const { service, receipts } = build();
      await service.restoreUserReceipts(USER);

      const where = (receipts.find as jest.Mock).mock.calls[0][0].where;
      expect(where.userId).toBe(USER);
      expect(where.isFulfilled).toBe(false);
    });
  });
});
