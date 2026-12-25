import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, In, LessThan, Repository } from 'typeorm';
import { PaginatedResult } from '@common/dto';
import { LocalizedTextDto } from '@common/localization';
import { Book } from '@modules/catalog/books/book.entity';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { Purchase } from '@modules/purchase/purchase.entity';
import { User } from '@modules/users/entities/user.entity';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { PaymeTransaction } from '@modules/payment/payme/payme-transaction.entity';
import { PaymeTransactionState } from '@modules/payment/payme/payme-transaction-state.enum';
import { PaymeOrderType } from '@modules/payment/payme/payme-order-type.enum';
import { TIYIN_PER_SOM, TRANSACTION_TIMEOUT_MS } from '@modules/payment/payme/payme.constants';
import { PaymentHistoryStatus, PaymentKind, PaymentMethod } from './payment-history.enum';
import { buildTransactionNumber, maskPhone } from './transaction-number';
import {
  PaymentDetailDto,
  PaymentListItemDto,
  PaymentsFilterDto,
  PaymentTypeFilter,
} from './dto/payment.dto';
import { PurchaseFormat } from '@modules/catalog/books/purchase-format.enum';
import { SubscriptionGift } from '@modules/gifts/subscription-gift.entity';

/** Yakuniy holatlar — har doim tarixda ko'rinadi. */
const TERMINAL_STATES = [
  PaymeTransactionState.COMPLETED,
  PaymeTransactionState.CANCELLED,
  PaymeTransactionState.CANCELLED_AFTER_COMPLETE,
];

const STATUS_BY_STATE: Record<number, PaymentHistoryStatus> = {
  [PaymeTransactionState.COMPLETED]: PaymentHistoryStatus.PAID,
  [PaymeTransactionState.CANCELLED]: PaymentHistoryStatus.FAILED,
  [PaymeTransactionState.CANCELLED_AFTER_COMPLETE]: PaymentHistoryStatus.REFUNDED,
  // Muddati o'tgan `CREATED` — pastdagi `visibleWhere` izohiga qarang.
  [PaymeTransactionState.CREATED]: PaymentHistoryStatus.FAILED,
};

/** Sovg'a obunasi (B13) tarixda obuna to'lovi bo'lib ko'rinadi. */
const ORDER_TYPES_BY_FILTER: Record<PaymentTypeFilter, PaymeOrderType[] | undefined> = {
  [PaymentTypeFilter.ALL]: undefined,
  [PaymentTypeFilter.SUBSCRIPTION]: [PaymeOrderType.SUBSCRIPTION, PaymeOrderType.GIFT],
  [PaymentTypeFilter.BOOK]: [PaymeOrderType.BOOK],
};

/**
 * Buyurtmasi topilmagan to'lov uchun zaxira sarlavha.
 *
 * Prodda shunday yozuv bor: tranzaksiya `COMPLETED`, lekin obuna qatori
 * o'chirilgan. To'lovni tarixdan yashirmaymiz — odam pul to'lagan va uni
 * ko'rishga haqli — lekin bo'sh sarlavha ilovada bo'm-bo'sh qator bo'lib
 * ko'rinardi.
 */
const FALLBACK_TITLE: Record<PaymentKind, LocalizedTextDto> = {
  [PaymentKind.SUBSCRIPTION]: {
    uz: "Obuna to'lovi",
    'uz-Cyrl': 'Обуна тўлови',
    ru: 'Оплата подписки',
    en: 'Subscription payment',
  } as LocalizedTextDto,
  [PaymentKind.BOOK]: {
    uz: 'Kitob xaridi',
    'uz-Cyrl': 'Китоб хариди',
    ru: 'Покупка книги',
    en: 'Book purchase',
  } as LocalizedTextDto,
};

/** Bitta sahifadagi tranzaksiyalar uchun yig'ilgan bog'liq ma'lumot. */
interface OrderContext {
  subscriptions: Map<string, UserSubscription>;
  gifts: Map<string, SubscriptionGift>;
  purchases: Map<string, Purchase>;
  plans: Map<string, SubscriptionPlan>;
  books: Map<string, Book>;
  formatsByBook: Map<string, BookFormat[]>;
}

/**
 * Xaridlar tarixi va chek (§3.32).
 *
 * **Yozuv birligi — Payme tranzaksiyasi, buyurtma emas.** Sabablari:
 * - ilovadagi ekran muvaffaqiyatsiz urinishni ham alohida qator qilib
 *   ko'rsatadi ("Gold · 1 oy obuna … O'tmadi"), bitta buyurtmaga esa bir
 *   necha urinish bo'lishi mumkin;
 * - tranzaksiya holati to'lovning taqdirini aniq beradi (bajarildi /
 *   bekor qilindi / qaytarildi), buyurtma holati esa yo'q;
 * - sovg'a va sovrin obunalari tabiiy ravishda chetda qoladi — ularda
 *   tranzaksiya yo'q (§3.32: `source ≠ PAYMENT` ro'yxatda bo'lmaydi).
 *
 * Mavjud `GET /purchases/me` ga tegilmaydi — ilova kitobga kirish holatini
 * shundan oladi.
 */
@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(PaymeTransaction)
    private readonly txnRepo: Repository<PaymeTransaction>,
    @InjectRepository(UserSubscription)
    private readonly subRepo: Repository<UserSubscription>,
    @InjectRepository(Purchase)
    private readonly purchaseRepo: Repository<Purchase>,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepo: Repository<SubscriptionPlan>,
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    @InjectRepository(BookEdition)
    private readonly editionRepo: Repository<BookEdition>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(SubscriptionGift)
    private readonly giftRepo: Repository<SubscriptionGift>,
  ) {}

  /**
   * Tarixda ko'rinadigan tranzaksiyalar sharti.
   *
   * Yakuniy holatlardan tashqari, **muddati o'tgan `CREATED`** ham kiradi va
   * `FAILED` bo'lib ko'rinadi (§3.32: "Payme muddati o'tsa FAILED ga
   * o'tadi"). Bu holat Payme `CancelTransaction` yubormay qolganda paydo
   * bo'ladi: bizda qatorni eskirtiradigan cron yo'q, `isExpired` esa faqat
   * o'sha tranzaksiya uchun navbatdagi chaqiruv kelganda ishlaydi. Shunda
   * foydalanuvchi urinib ko'rgan to'lovini tarixda umuman ko'rmay qolardi.
   *
   * Muddati o'tmagan `CREATED` esa ko'rinmaydi — bu hali davom etayotgan
   * to'lov, tarix emas.
   */
  private visibleWhere(
    userId: string,
    orderTypes?: PaymeOrderType[],
  ): FindOptionsWhere<PaymeTransaction>[] {
    const base = { userId, ...(orderTypes ? { orderType: In(orderTypes) } : {}) };
    return [
      { ...base, state: In(TERMINAL_STATES) },
      {
        ...base,
        state: PaymeTransactionState.CREATED,
        createTime: LessThan(Date.now() - TRANSACTION_TIMEOUT_MS),
      },
    ];
  }

  /** Foydalanuvchining to'lovlari — eng yangisi birinchi. */
  async listMine(
    userId: string,
    filter: PaymentsFilterDto,
  ): Promise<PaginatedResult<PaymentListItemDto>> {
    const [txns, total] = await this.txnRepo.findAndCount({
      where: this.visibleWhere(userId, ORDER_TYPES_BY_FILTER[filter.type]),
      // `id` — ikkinchi kalit: bir millisekundda tushgan ikki yozuv
      // sahifalar orasida o'rin almashib, biri ikki marta chiqmasin.
      order: { createTime: 'DESC', id: 'DESC' },
      skip: filter.skip,
      take: filter.limit,
    });

    const context = await this.loadContext(txns);
    const items = txns.map((txn) => this.toListItem(txn, context));

    return new PaginatedResult(items, total, filter.page, filter.limit);
  }

  /** Bitta to'lov — chek uchun. Boshqa foydalanuvchiniki bo'lsa topilmaydi. */
  async findMine(userId: string, paymentId: string): Promise<PaymentDetailDto> {
    const txn = await this.txnRepo.findOne({
      where: this.visibleWhere(userId).map((w) => ({ ...w, id: paymentId })),
    });
    if (!txn) {
      throw new NotFoundException('payment.not_found');
    }

    const context = await this.loadContext([txn]);
    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: { id: true, fullName: true, phone: true },
    });

    return {
      ...this.toListItem(txn, context),
      transactionId: buildTransactionNumber(txn.paymeId, this.createdAtOf(txn)),
      account: {
        fullName: user?.fullName ?? null,
        phoneMasked: maskPhone(user?.phone ?? null),
      },
      // Promokodlar hali yo'q (P2) — shartnomadagi maydonlar o'rnida turadi.
      promoCode: null,
      total: this.amountOf(txn, context),
    };
  }

  /**
   * Sahifadagi tranzaksiyalar uchun bog'liq yozuvlarni **paketda** o'qiydi:
   * har tranzaksiya uchun alohida so'rov yuborilsa, 20 ta yozuvli sahifa
   * 80 ga yaqin so'rovga aylanardi.
   */
  private async loadContext(txns: PaymeTransaction[]): Promise<OrderContext> {
    const subIds = this.orderIdsOf(txns, PaymeOrderType.SUBSCRIPTION);
    const purchaseIds = this.orderIdsOf(txns, PaymeOrderType.BOOK);
    const giftIds = this.orderIdsOf(txns, PaymeOrderType.GIFT);

    const [subscriptions, purchases, gifts] = await Promise.all([
      this.findByIds(this.subRepo, subIds),
      this.findByIds(this.purchaseRepo, purchaseIds),
      this.findByIds(this.giftRepo, giftIds),
    ]);

    const planIds = [...new Set([...subscriptions, ...gifts].map((s) => s.planId).filter(Boolean))];
    const bookIds = [...new Set(purchases.map((p) => p.bookId).filter(Boolean))];

    const [plans, books, editions] = await Promise.all([
      // `withDeleted` — katalogdan olib tashlangan tarif ham chekda ko'rinsin.
      planIds.length
        ? this.planRepo.find({ where: { id: In(planIds) }, withDeleted: true })
        : Promise.resolve([]),
      bookIds.length
        ? this.bookRepo.find({ where: { id: In(bookIds) }, withDeleted: true })
        : Promise.resolve([]),
      bookIds.length
        ? this.editionRepo.find({
            where: { bookId: In(bookIds) },
            select: { id: true, bookId: true, format: true },
          })
        : Promise.resolve([]),
    ]);

    const formatsByBook = new Map<string, BookFormat[]>();
    for (const edition of editions) {
      const list = formatsByBook.get(edition.bookId) ?? [];
      list.push(edition.format);
      formatsByBook.set(edition.bookId, list);
    }

    return {
      subscriptions: new Map(subscriptions.map((s) => [s.id, s])),
      gifts: new Map(gifts.map((g) => [g.id, g])),
      purchases: new Map(purchases.map((p) => [p.id, p])),
      plans: new Map(plans.map((p) => [p.id, p])),
      books: new Map(books.map((b) => [b.id, b])),
      formatsByBook,
    };
  }

  private findByIds<T extends { id: string }>(repo: Repository<T>, ids: string[]): Promise<T[]> {
    return ids.length ? repo.find({ where: { id: In(ids) } as never }) : Promise.resolve([]);
  }

  private orderIdsOf(txns: PaymeTransaction[], type: PaymeOrderType): string[] {
    return [...new Set(txns.filter((t) => t.orderType === type).map((t) => t.orderId))];
  }

  private toListItem(txn: PaymeTransaction, context: OrderContext): PaymentListItemDto {
    const base = {
      id: txn.id,
      amount: this.amountOf(txn, context),
      // Promokodlar qo'shilmaguncha chegirma yo'q — shartnomadagi maydonlar
      // bo'sh qolmasin deb hisoblangan qiymat beriladi.
      originalAmount: this.amountOf(txn, context),
      discountAmount: 0,
      currency: 'UZS',
      status: STATUS_BY_STATE[txn.state],
      paymentMethod: PaymentMethod.PAYME,
      createdAt: this.createdAtOf(txn),
    };

    if (txn.orderType === PaymeOrderType.SUBSCRIPTION) {
      const sub = context.subscriptions.get(txn.orderId);
      const plan = sub ? context.plans.get(sub.planId) : undefined;
      // Muddat **shu** tranzaksiya to'lab bergan bo'lsagina ko'rsatiladi.
      // Bitta buyurtmaga bir necha urinish bo'lishi mumkin (bekor qilingandan
      // keyin yangisi ochiladi), muddat esa buyurtma qatorida — ya'ni
      // yiqilgan urinish ham muvaffaqiyatlisining sanalarini ko'rsatib,
      // chekda "Amal muddati …" deb turib olardi.
      const paidByThisTxn = !!sub && sub.txnId === txn.paymeId;
      return {
        ...base,
        kind: PaymentKind.SUBSCRIPTION,
        title: (plan?.name as LocalizedTextDto) ?? FALLBACK_TITLE[PaymentKind.SUBSCRIPTION],
        planId: plan?.id ?? null,
        tier: plan?.tier ?? null,
        periodDays: plan?.periodDays ?? null,
        periodMonths: plan?.periodMonths ?? null,
        validFrom: paidByThisTxn ? (sub.startsAt ?? null) : null,
        validTo: paidByThisTxn ? (sub.expiresAt ?? null) : null,
      };
    }

    if (txn.orderType === PaymeOrderType.GIFT) {
      // Sovg'a — obuna to'lovi sifatida (yangi `kind` eski ilovani
      // buzardi). Amal muddati yo'q: obuna xaridorga emas, oluvchiga.
      const gift = context.gifts.get(txn.orderId);
      const plan = gift ? context.plans.get(gift.planId) : undefined;
      return {
        ...base,
        kind: PaymentKind.SUBSCRIPTION,
        title: plan ? giftTitle(plan.name) : FALLBACK_TITLE[PaymentKind.SUBSCRIPTION],
        planId: plan?.id ?? null,
        tier: plan?.tier ?? null,
        periodDays: plan?.periodDays ?? null,
        periodMonths: plan?.periodMonths ?? null,
        validFrom: null,
        validTo: null,
      };
    }

    const purchase = context.purchases.get(txn.orderId);
    const book = purchase ? context.books.get(purchase.bookId) : undefined;
    return {
      ...base,
      kind: PaymentKind.BOOK,
      title: (book?.title as LocalizedTextDto) ?? FALLBACK_TITLE[PaymentKind.BOOK],
      bookId: book?.id ?? null,
      coverUrl: book?.coverUrl ?? null,
      // Bitta format sotib olingan bo'lsa (B5) — faqat o'sha; aks holda
      // chekda "E-kitob + Audio" turib, audio litsenziyasi 403 berardi.
      // `BOTH` va eski xarid (`null`) — kitobning barcha formatlari.
      formats:
        purchase?.format === PurchaseFormat.EBOOK
          ? [BookFormat.EBOOK]
          : purchase?.format === PurchaseFormat.AUDIO
            ? [BookFormat.AUDIO]
            : book
              ? (context.formatsByBook.get(book.id) ?? [])
              : [],
    };
  }

  /**
   * To'langan summa — so'mda, **tranzaksiyadan**.
   *
   * Buyurtmadagi `amount` emas: uni `activateByProvider` faollashtirish
   * paytidagi tarif narxi bilan qayta yozadi. Admin kassa ochilgandan keyin
   * narxni o'zgartirsa, chekda kartadan yechilganidan boshqa summa turardi.
   * Tranzaksiyadagi qiymat esa `CreateTransaction` da `assertAmount` bilan
   * tasdiqlangan — Payme aynan shuncha olgan.
   */
  private amountOf(txn: PaymeTransaction, context: OrderContext): number {
    if (txn.amount > 0) {
      return Math.round(txn.amount / TIYIN_PER_SOM);
    }
    const order =
      txn.orderType === PaymeOrderType.SUBSCRIPTION
        ? context.subscriptions.get(txn.orderId)
        : txn.orderType === PaymeOrderType.GIFT
          ? context.gifts.get(txn.orderId)
          : context.purchases.get(txn.orderId);
    return order?.amount ?? 0;
  }

  /** Payme bergan vaqt (ms) — yozuvning o'z `created_at` idan ishonchliroq. */
  private createdAtOf(txn: PaymeTransaction): Date {
    return txn.createTime ? new Date(txn.createTime) : txn.createdAt;
  }
}

/** "Sovg'a: <tarif nomi>" — har tilda. */
function giftTitle(name: LocalizedTextDto | Record<string, string>): LocalizedTextDto {
  const n = name as Record<string, string | undefined>;
  const pick = (lang: string) => n[lang] ?? n.uz ?? '';
  return {
    uz: `Sovg'a: ${pick('uz')}`,
    'uz-Cyrl': `Совға: ${pick('uz-Cyrl')}`,
    ru: `Подарок: ${pick('ru')}`,
    en: `Gift: ${pick('en')}`,
  } as LocalizedTextDto;
}
