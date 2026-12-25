import { NotFoundException } from '@nestjs/common';
import { In, Repository } from 'typeorm';
import { Book } from '@modules/catalog/books/book.entity';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { Purchase } from '@modules/purchase/purchase.entity';
import { User } from '@modules/users/entities/user.entity';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { PaymeTransaction } from '@modules/payment/payme/payme-transaction.entity';
import { PaymeTransactionState } from '@modules/payment/payme/payme-transaction-state.enum';
import { PaymeOrderType } from '@modules/payment/payme/payme-order-type.enum';
import { PaymentsService } from './payments.service';
import { PaymentHistoryStatus, PaymentKind, PaymentMethod } from './payment-history.enum';
import { PaymentsFilterDto, PaymentTypeFilter } from './dto/payment.dto';

describe('PaymentsService', () => {
  const USER = 'u1';
  const CREATED = Date.UTC(2026, 8, 23, 14, 32);

  let txnFindAndCount: jest.Mock;
  let txnFindOne: jest.Mock;
  let subFind: jest.Mock;
  let purchaseFind: jest.Mock;
  let planFind: jest.Mock;
  let bookFind: jest.Mock;
  let editionFind: jest.Mock;
  let userFindOne: jest.Mock;
  let giftFind: jest.Mock;
  let service: PaymentsService;

  const txn = (over: Partial<PaymeTransaction> = {}): PaymeTransaction =>
    ({
      id: 't-1',
      paymeId: 'pm-1',
      orderType: PaymeOrderType.SUBSCRIPTION,
      orderId: 'o-sub',
      userId: USER,
      amount: 2_999_900,
      state: PaymeTransactionState.COMPLETED,
      createTime: CREATED,
      ...over,
    }) as PaymeTransaction;

  const plan = {
    id: 'p-silver',
    name: { uz: 'Silver' },
    tier: SubscriptionTier.SILVER,
    periodDays: 30,
    periodMonths: 1,
  } as SubscriptionPlan;

  const sub = {
    id: 'o-sub',
    planId: 'p-silver',
    amount: 29999,
    txnId: 'pm-1',
    startsAt: new Date('2026-09-23T14:32:00Z'),
    expiresAt: new Date('2026-10-23T14:32:00Z'),
  } as UserSubscription;

  const book = { id: 'b-1', title: { uz: 'Kitob' }, coverUrl: 'https://x/c.webp' } as Book;
  const purchase = { id: 'o-book', bookId: 'b-1', amount: 25000 } as Purchase;

  const filter = (over: Partial<PaymentsFilterDto> = {}): PaymentsFilterDto =>
    Object.assign(new PaymentsFilterDto(), { type: PaymentTypeFilter.ALL }, over);

  beforeEach(() => {
    jest.resetAllMocks();
    txnFindAndCount = jest.fn().mockResolvedValue([[], 0]);
    txnFindOne = jest.fn();
    subFind = jest.fn().mockResolvedValue([]);
    purchaseFind = jest.fn().mockResolvedValue([]);
    planFind = jest.fn().mockResolvedValue([]);
    bookFind = jest.fn().mockResolvedValue([]);
    editionFind = jest.fn().mockResolvedValue([]);
    userFindOne = jest.fn().mockResolvedValue({ fullName: 'Ali', phone: '+998901234567' });
    giftFind = jest.fn().mockResolvedValue([]);

    service = new PaymentsService(
      {
        findAndCount: txnFindAndCount,
        findOne: txnFindOne,
      } as unknown as Repository<PaymeTransaction>,
      { find: subFind } as unknown as Repository<UserSubscription>,
      { find: purchaseFind } as unknown as Repository<Purchase>,
      { find: planFind } as unknown as Repository<SubscriptionPlan>,
      { find: bookFind } as unknown as Repository<Book>,
      { find: editionFind } as unknown as Repository<BookEdition>,
      { findOne: userFindOne } as unknown as Repository<User>,
      { find: giftFind } as never,
    );
  });

  describe('listMine', () => {
    it("obuna to'lovi shartnomadagi maydonlar bilan qaytadi", async () => {
      txnFindAndCount.mockResolvedValue([[txn()], 1]);
      subFind.mockResolvedValue([sub]);
      planFind.mockResolvedValue([plan]);

      const { items } = await service.listMine(USER, filter());

      expect(items[0]).toEqual({
        id: 't-1',
        kind: PaymentKind.SUBSCRIPTION,
        title: { uz: 'Silver' },
        amount: 29999,
        originalAmount: 29999,
        discountAmount: 0,
        currency: 'UZS',
        status: PaymentHistoryStatus.PAID,
        paymentMethod: PaymentMethod.PAYME,
        createdAt: new Date(CREATED),
        planId: 'p-silver',
        tier: SubscriptionTier.SILVER,
        periodDays: 30,
        periodMonths: 1,
        validFrom: sub.startsAt,
        validTo: sub.expiresAt,
      });
    });

    it("kitob to'lovida bookId, muqova va formatlar bo'ladi", async () => {
      txnFindAndCount.mockResolvedValue([
        // Payme tiyinda yuboradi: 25 000 so'm = 2 500 000 tiyin.
        [txn({ orderType: PaymeOrderType.BOOK, orderId: 'o-book', amount: 2_500_000 })],
        1,
      ]);
      purchaseFind.mockResolvedValue([purchase]);
      bookFind.mockResolvedValue([book]);
      editionFind.mockResolvedValue([
        { bookId: 'b-1', format: BookFormat.EBOOK },
        { bookId: 'b-1', format: BookFormat.AUDIO },
      ]);

      const [item] = (await service.listMine(USER, filter())).items;

      expect(item).toMatchObject({
        kind: PaymentKind.BOOK,
        title: { uz: 'Kitob' },
        bookId: 'b-1',
        coverUrl: 'https://x/c.webp',
        amount: 25000,
      });
      expect(item.formats?.sort()).toEqual([BookFormat.AUDIO, BookFormat.EBOOK]);
    });

    it('faqat elektron variant olingan bo‘lsa — chekda faqat EBOOK (B5)', async () => {
      // Aks holda chekda "E-kitob + Audio" turib, audio litsenziyasi 403 berardi.
      txnFindAndCount.mockResolvedValue([
        [txn({ orderType: PaymeOrderType.BOOK, orderId: 'o-book', amount: 1_200_000 })],
        1,
      ]);
      purchaseFind.mockResolvedValue([{ ...purchase, format: 'EBOOK' }]);
      bookFind.mockResolvedValue([book]);
      editionFind.mockResolvedValue([
        { bookId: 'b-1', format: BookFormat.EBOOK },
        { bookId: 'b-1', format: BookFormat.AUDIO },
      ]);

      const [item] = (await service.listMine(USER, filter())).items;

      expect(item.formats).toEqual([BookFormat.EBOOK]);
    });

    it.each([
      [PaymeTransactionState.COMPLETED, PaymentHistoryStatus.PAID],
      [PaymeTransactionState.CANCELLED, PaymentHistoryStatus.FAILED],
      [PaymeTransactionState.CANCELLED_AFTER_COMPLETE, PaymentHistoryStatus.REFUNDED],
    ])('holat %i → %s', async (state, expected) => {
      txnFindAndCount.mockResolvedValue([[txn({ state })], 1]);
      subFind.mockResolvedValue([sub]);
      planFind.mockResolvedValue([plan]);

      expect((await service.listMine(USER, filter())).items[0].status).toBe(expected);
    });

    it("yakuniy holatlar va muddati o'tgan CREATED so'raladi", async () => {
      await service.listMine(USER, filter());

      const [terminal, expired] = txnFindAndCount.mock.calls[0][0].where;
      expect(terminal).toMatchObject({
        userId: USER,
        state: In([
          PaymeTransactionState.COMPLETED,
          PaymeTransactionState.CANCELLED,
          PaymeTransactionState.CANCELLED_AFTER_COMPLETE,
        ]),
      });
      // §3.32: "Payme muddati o'tsa FAILED ga o'tadi" — Payme bekor qilishni
      // yubormay qolsa ham urinish tarixda ko'rinishi kerak.
      expect(expired).toMatchObject({ userId: USER, state: PaymeTransactionState.CREATED });
      expect(expired.createTime).toBeDefined();
    });

    it("muddati o'tgan CREATED ilovaga FAILED bo'lib ko'rinadi", async () => {
      txnFindAndCount.mockResolvedValue([[txn({ state: PaymeTransactionState.CREATED })], 1]);
      subFind.mockResolvedValue([sub]);
      planFind.mockResolvedValue([plan]);

      expect((await service.listMine(USER, filter())).items[0].status).toBe(
        PaymentHistoryStatus.FAILED,
      );
    });

    it.each([
      // Sovg'a obunasi (B13) obuna filtriga kiradi.
      [PaymentTypeFilter.SUBSCRIPTION, [PaymeOrderType.SUBSCRIPTION, PaymeOrderType.GIFT]],
      [PaymentTypeFilter.BOOK, [PaymeOrderType.BOOK]],
    ])('filtr %s → orderType %j', async (type, orderTypes) => {
      await service.listMine(USER, filter({ type }));

      // Filtr ikkala shoxga ham qo'llanishi shart.
      for (const where of txnFindAndCount.mock.calls[0][0].where) {
        expect(where.orderType.value).toEqual(orderTypes);
      }
    });

    it("filtr 'all' bo'lsa tur bo'yicha cheklanmaydi", async () => {
      await service.listMine(USER, filter());

      for (const where of txnFindAndCount.mock.calls[0][0].where) {
        expect(where.orderType).toBeUndefined();
      }
    });

    it('eng yangisi birinchi, teng vaqtda id bilan ajratiladi', async () => {
      await service.listMine(USER, filter());

      expect(txnFindAndCount.mock.calls[0][0].order).toEqual({
        createTime: 'DESC',
        id: 'DESC',
      });
    });

    it("bog'liq yozuvlar paketda o'qiladi (N+1 yo'q)", async () => {
      txnFindAndCount.mockResolvedValue([
        [
          txn({ id: 't-1', paymeId: 'pm-1', orderId: 'o-sub' }),
          txn({ id: 't-2', paymeId: 'pm-2', orderId: 'o-sub' }),
          txn({ id: 't-3', paymeId: 'pm-3', orderType: PaymeOrderType.BOOK, orderId: 'o-book' }),
        ],
        3,
      ]);
      subFind.mockResolvedValue([sub]);
      planFind.mockResolvedValue([plan]);
      purchaseFind.mockResolvedValue([purchase]);
      bookFind.mockResolvedValue([book]);

      const { items } = await service.listMine(USER, filter());

      expect(items).toHaveLength(3);
      for (const mock of [subFind, purchaseFind, planFind, bookFind, editionFind]) {
        expect(mock).toHaveBeenCalledTimes(1);
      }
      // Takrorlangan orderId ikki marta so'ralmaydi.
      expect(subFind.mock.calls[0][0].where.id).toEqual(In(['o-sub']));
    });

    it("to'lov yo'q bo'lsa bog'liq jadvallar umuman so'ralmaydi", async () => {
      const result = await service.listMine(USER, filter());

      expect(result.items).toEqual([]);
      expect(result.meta.total).toBe(0);
      for (const mock of [subFind, purchaseFind, planFind, bookFind, editionFind]) {
        expect(mock).not.toHaveBeenCalled();
      }
    });

    it('sahifalash meta bilan qaytadi', async () => {
      txnFindAndCount.mockResolvedValue([[txn()], 42]);
      subFind.mockResolvedValue([sub]);
      planFind.mockResolvedValue([plan]);

      const { meta } = await service.listMine(USER, filter({ page: 2, limit: 20 }));

      expect(meta).toMatchObject({ total: 42, page: 2, limit: 20, totalPages: 3 });
      expect(txnFindAndCount.mock.calls[0][0].skip).toBe(20);
      // `take` bo'lmasa butun tarix har sahifada qaytardi.
      expect(txnFindAndCount.mock.calls[0][0].take).toBe(20);
    });

    // Buyurtmadagi `amount` ni `activateByProvider` o'sha paytdagi tarif
    // narxi bilan qayta yozadi. Admin kassa ochilgandan keyin narxni
    // oshirsa, chekda kartadan yechilganidan boshqa summa turardi.
    it('summa tranzaksiyadan olinadi, buyurtmadan emas', async () => {
      txnFindAndCount.mockResolvedValue([[txn({ amount: 2_999_900 })], 1]);
      subFind.mockResolvedValue([{ ...sub, amount: 34999 }]);
      planFind.mockResolvedValue([plan]);

      const [item] = (await service.listMine(USER, filter())).items;

      expect(item.amount).toBe(29999);
      expect(item.originalAmount).toBe(29999);
    });

    it('buyurtma topilmasa ham yiqilmaydi', async () => {
      txnFindAndCount.mockResolvedValue([[txn({ amount: 2_999_900 })], 1]);

      const [item] = (await service.listMine(USER, filter())).items;

      expect(item.amount).toBe(29999);
      // Prodda shunday yozuv bor (obuna qatori o'chirilgan) — ilovada
      // bo'm-bo'sh qator ko'rinmasin.
      expect(item.title).toMatchObject({ uz: "Obuna to'lovi" });
      expect(item.planId).toBeNull();
    });
  });

  it("sovg'a to'lovi (B13) — obuna to'lovi sifatida, muddatsiz", async () => {
    txnFindAndCount.mockResolvedValue([
      [txn({ orderType: PaymeOrderType.GIFT, orderId: 'o-gift' })],
      1,
    ]);
    giftFind.mockResolvedValue([{ id: 'o-gift', planId: 'p-silver', amount: 29999 }]);
    planFind.mockResolvedValue([plan]);

    const [item] = (await service.listMine(USER, filter())).items;

    expect(item).toMatchObject({
      kind: 'SUBSCRIPTION',
      title: { uz: "Sovg'a: Silver" },
      planId: 'p-silver',
      validFrom: null,
      validTo: null,
      amount: 29999,
    });
  });

  it("kitobi topilmagan to'lov ham zaxira sarlavha oladi", async () => {
    txnFindAndCount.mockResolvedValue([
      [txn({ orderType: PaymeOrderType.BOOK, orderId: 'o-yoq' })],
      1,
    ]);

    const [item] = (await service.listMine(USER, filter())).items;

    expect(item.title).toMatchObject({ uz: 'Kitob xaridi' });
    expect(item.bookId).toBeNull();
    expect(item.formats).toEqual([]);
  });

  describe('bitta buyurtmaga bir necha urinish', () => {
    // Bekor qilingan urinishdan keyin o'sha buyurtmani qayta to'lash mumkin
    // (`assertNoActiveTransaction` faqat CREATED/COMPLETED ni bloklaydi).
    // Muddat esa buyurtma qatorida saqlanadi — ya'ni yiqilgan urinish ham
    // muvaffaqiyatlisining sanalarini ko'rsatib qo'yishi mumkin edi.
    beforeEach(() => {
      txnFindAndCount.mockResolvedValue([
        [
          txn({ id: 't-paid', paymeId: 'pm-1', state: PaymeTransactionState.COMPLETED }),
          txn({ id: 't-failed', paymeId: 'pm-0', state: PaymeTransactionState.CANCELLED }),
        ],
        2,
      ]);
      // Buyurtmani to'lab bergan tranzaksiya — `pm-1`.
      subFind.mockResolvedValue([sub]);
      planFind.mockResolvedValue([plan]);
    });

    it("muddat faqat to'lab bergan tranzaksiyada ko'rinadi", async () => {
      const { items } = await service.listMine(USER, filter());
      const paid = items.find((i) => i.id === 't-paid');

      expect(paid?.validFrom).toEqual(sub.startsAt);
      expect(paid?.validTo).toEqual(sub.expiresAt);
    });

    it("yiqilgan urinishda muddat ko'rsatilmaydi", async () => {
      const { items } = await service.listMine(USER, filter());
      const failed = items.find((i) => i.id === 't-failed');

      expect(failed?.status).toBe(PaymentHistoryStatus.FAILED);
      expect(failed?.validFrom).toBeNull();
      expect(failed?.validTo).toBeNull();
      // Tarif ma'lumoti esa qoladi — ilova sarlavhani shundan yasaydi.
      expect(failed?.tier).toBe(SubscriptionTier.SILVER);
      expect(failed?.periodMonths).toBe(1);
    });

    it("qaytarilgan to'lovda ham muddat ko'rsatilmaydi", async () => {
      txnFindAndCount.mockResolvedValue([
        [
          txn({
            id: 't-ref',
            paymeId: 'pm-0',
            state: PaymeTransactionState.CANCELLED_AFTER_COMPLETE,
          }),
        ],
        1,
      ]);

      const [item] = (await service.listMine(USER, filter())).items;

      expect(item.status).toBe(PaymentHistoryStatus.REFUNDED);
      expect(item.validTo).toBeNull();
    });
  });

  describe('findMine', () => {
    it('chek tranzaksiya raqami va niqoblangan telefon bilan', async () => {
      txnFindOne.mockResolvedValue(txn());
      subFind.mockResolvedValue([sub]);
      planFind.mockResolvedValue([plan]);

      const receipt = await service.findMine(USER, 't-1');

      expect(receipt.transactionId).toMatch(/^FN-260923-\d{5}$/);
      expect(receipt.account).toEqual({ fullName: 'Ali', phoneMasked: '+998 •• ••• •• ••' });
      expect(receipt.total).toBe(29999);
      expect(receipt.promoCode).toBeNull();
    });

    it("boshqa foydalanuvchining to'lovi topilmaydi", async () => {
      txnFindOne.mockResolvedValue(null);

      await expect(service.findMine(USER, 't-9')).rejects.toBeInstanceOf(NotFoundException);
      // Egalik va ko'rinish sharti so'rovning o'zida — keyin filtrlanmaydi.
      for (const where of txnFindOne.mock.calls[0][0].where) {
        expect(where.userId).toBe(USER);
        expect(where.id).toBe('t-9');
        expect(where.state).toBeDefined();
      }
    });

    it("chekda to'liq telefon raqami bo'lmaydi", async () => {
      txnFindOne.mockResolvedValue(txn());
      subFind.mockResolvedValue([sub]);
      planFind.mockResolvedValue([plan]);

      const receipt = await service.findMine(USER, 't-1');

      expect(JSON.stringify(receipt)).not.toContain('901234567');
    });
  });
});
