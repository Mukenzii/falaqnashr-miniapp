import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import { PromoCodesService } from '@modules/promo-codes/promo-codes.service';
import { PurchaseService } from '@modules/purchase/purchase.service';
import { PurchaseStatus } from '@modules/purchase/purchase-status.enum';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { PaymentInfo } from '@modules/payment/payment-info.interface';
import { GiftsService } from '@modules/gifts/gifts.service';
import { GiftStatus } from '@modules/gifts/gift-status.enum';
import { PaymeOrderType } from './payme-order-type.enum';
import { PaymeErrors } from './payme-error';
import { PaymeTransactionState } from './payme-transaction-state.enum';

/** Buyurtma turi uchun "to'landi" holati. */
export function paidStatusFor(type: PaymeOrderType): string {
  switch (type) {
    case PaymeOrderType.BOOK:
      return PurchaseStatus.PAID;
    case PaymeOrderType.GIFT:
      // `REDEEMED` ham to'langan, lekin u `PAID` dan keyin keladi:
      // takroriy webhook `already paid` emas, `not payable` oladi.
      return GiftStatus.PAID;
    default:
      return SubscriptionStatus.ACTIVE;
  }
}

/** Buyurtma turi uchun "to'lov kutilmoqda" holati. */
function pendingStatusFor(type: PaymeOrderType): string {
  switch (type) {
    case PaymeOrderType.BOOK:
      return PurchaseStatus.PENDING;
    case PaymeOrderType.GIFT:
      return GiftStatus.PENDING;
    default:
      return SubscriptionStatus.PENDING;
  }
}

/** Soliq cheki (fiskalizatsiya) uchun to'liq yechilgan mahsulot ma'lumoti. */
export interface FiscalItem {
  title: string;
  mxikCode: string;
  packageCode: string;
  vatPercent: number;
}

/** Mijoz to'lamoqchi bo'lgan buyurtma — egalik va holat tekshirilgandan keyin. */
export interface OwnedPendingOrder {
  /** Buyurtma summasi — so'mda. */
  amountSom: number;
  /** Chek tavsifi uchun nom (kitob yoki tarif nomi). */
  title: string;
  /** Fiskalizatsiya ma'lumoti (MXIK+package berilgan bo'lsa). */
  fiscal?: FiscalItem;
}

/** To'lash mumkin bo'lgan buyurtma ma'lumoti (normallashtirilgan). */
export interface ResolvedOrder {
  /** Aniqlangan buyurtma turi (avto-aniqlangan yoki berilgan). */
  type: PaymeOrderType;
  userId: string;
  /** Buyurtma summasi — so'mda. */
  amountSom: number;
  /** Fiskalizatsiya ma'lumoti (MXIK+package berilgan bo'lsa), aks holda undefined. */
  fiscal?: FiscalItem;
}

/**
 * Payme bilan domen (Purchase/Subscription) o'rtasidagi ko'prik. Buyurtmani
 * `type` bo'yicha topadi, to'lanadigan holatga tekshiradi va fulfillment/revoke
 * ni tegishli servisga yo'naltiradi. Payme-ga bog'liq holatlarda `PaymeError`
 * tashlaydi (webhook to'g'ri kod qaytarishi uchun).
 */
@Injectable()
export class PaymeOrderService {
  private readonly logger = new Logger(PaymeOrderService.name);

  /**
   * Bitta to'lovning maksimal summasi (so'm) yoki `undefined` —
   * chegara yo'q. Productionda doim `undefined`.
   */
  private readonly maxChargeSom?: number;

  /** Fiskalizatsiya global default (kitob/tarifда berilmasa ishlatiladi). */
  private readonly fiscalDefault: {
    mxik?: string;
    packageCode?: string;
    vatPercent: number;
  };

  constructor(
    config: ConfigService,
    private readonly purchases: PurchaseService,
    private readonly subscriptions: SubscriptionsService,
    private readonly promos: PromoCodesService,
    private readonly dataSource: DataSource,
    private readonly gifts: GiftsService,
  ) {
    const maxCharge = config.get<number>('payme.subscribe.maxChargeSom');
    this.maxChargeSom = typeof maxCharge === 'number' && maxCharge > 0 ? maxCharge : undefined;
    if (this.maxChargeSom) {
      this.logger.warn(
        `Payme to'lov chegarasi yoqilgan: ${this.maxChargeSom} so'm. ` +
          'Bu **sinov tasmasi** — productionda berilmasligi kerak.',
      );
    }

    this.fiscalDefault = {
      mxik: config.get<string>('payme.fiscal.mxik') || undefined,
      packageCode: config.get<string>('payme.fiscal.packageCode') || undefined,
      vatPercent: config.get<number>('payme.fiscal.vatPercent') ?? 0,
    };
  }

  /**
   * Buyurtma yaratilgandan keyin to'lab bo'lmaydigan bo'lib qolganmi.
   *
   * - Kitob: kitob endi sotilmaydi — obunaga o'tgan (B6), nashrdan
   *   olingan yoki o'chirilgan. Aks holda obunada bor kitob uchun pul
   *   yechilardi (checkout obunaga o'tishdan bir daqiqa oldin ochilgan).
   * - Obuna: kirish narxi allaqachon ishlatilgan (`isIntroPriceSpent`).
   */
  private async isNoLongerPayable(
    type: PaymeOrderType,
    orderId: string,
    manager?: EntityManager,
    lock = false,
  ): Promise<boolean> {
    if (type === PaymeOrderType.BOOK) {
      return !(await this.purchases.isBookStillSold(orderId));
    }
    if (type === PaymeOrderType.GIFT) {
      return !(await this.gifts.isPlanStillSold(orderId));
    }
    return this.isIntroPriceSpent(type, orderId, manager, lock);
  }

  /**
   * Kirish narxli buyurtma uchun to'lov hali ochiqmi (B4).
   *
   * Narx buyurtma yaratilganda hisoblanadi, shuning uchun oyna ichida
   * bir nechta buyurtma ochib, keyin hammasini arzon to'lash mumkin
   * edi — hali birortasi to'lanmagani uchun har biri "birinchi obuna"
   * bo'lib ko'rinardi. Shu yerda rad etiladi, agar:
   * - foydalanuvchida pulli obuna allaqachon bor, yoki
   * - boshqa kirish narxli buyurtmasi uchun Payme pulni **olib
   *   bo'lgan** (`COMPLETED`), faollashtirish esa hali kutilmoqda.
   *
   * `lock` — `PerformTransaction` ichida: foydalanuvchi bo'yicha
   * advisory qulf ostida o'qiladi va qulf `COMPLETED` yozuvi commit
   * bo'lguncha turadi. Usiz ikki to'lov bir necha soniya farq bilan
   * kelsa, ikkalasi ham "hali hech narsa to'lanmagan" ni ko'rardi.
   *
   * Faqat **to'lovdan oldingi** yo'llarda chaqiriladi (Check, Create,
   * Perform, checkout). Tiklash va faollashtirish buni ko'rmaydi: pul
   * olingan buyurtma baribir faollashtiriladi.
   */
  async isIntroPriceSpent(
    type: PaymeOrderType,
    orderId: string,
    manager: EntityManager = this.dataSource.manager,
    lock = false,
  ): Promise<boolean> {
    if (type !== PaymeOrderType.SUBSCRIPTION) {
      return false;
    }
    const userId = await this.subscriptions.introOrderOwner(orderId, manager);
    if (!userId) {
      return false;
    }
    if (lock) {
      await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
        `intro-price:${userId}`,
      ]);
    }
    if (await this.subscriptions.hasPaidSubscription(userId, manager)) {
      return true;
    }
    // Ustunlar camelCase (`"orderId"`, `"userId"`, `"orderType"`) — jadval
    // `SnakeNamingStrategy` siz yaratilgan. Mock'li test buni ushlamaydi.
    const otherPaid: unknown[] = await manager.query(
      `SELECT 1
         FROM payme_transactions t
         JOIN user_subscriptions s ON s.id = t."orderId"
        WHERE t."userId" = $1
          AND t.state = $2
          AND t."orderType" = $3
          AND t."orderId" <> $4
          AND s.intro_price_applied
        LIMIT 1`,
      [userId, PaymeTransactionState.COMPLETED, PaymeOrderType.SUBSCRIPTION, orderId],
    );
    return otherPaid.length > 0;
  }

  /**
   * `PerformTransaction` tranzaksiyasi ichida, `COMPLETED` yozilishidan
   * oldin. `CreateTransaction` da ham tekshirilgan, lekin orada vaqt
   * bor (karta, SMS kod) va Payme sahifalari oldindan bir nechta
   * ochilgan bo'lishi mumkin. Rad etilgan tranzaksiyani Payme
   * `CancelTransaction` bilan bekor qiladi — karta bloki qaytadi.
   */
  async assertStillPayable(
    type: PaymeOrderType,
    orderId: string,
    manager: EntityManager,
  ): Promise<void> {
    if (await this.isNoLongerPayable(type, orderId, manager, true)) {
      throw PaymeErrors.orderNotPayable();
    }
  }

  /**
   * Buyurtmani topadi va to'lov uchun tekshiradi. `type` berilmasa (Payme kassa
   * faqat `order_id` account maydoni bilan ochilgan bo'lsa) — `order_id` bo'yicha
   * avval xarid, so'ng obuna jadvalidan avtomatik aniqlanadi. Xatolar `PaymeError`:
   * topilmasa ORDER_NOT_FOUND, to'langan bo'lsa ORDER_ALREADY_PAID, boshqa
   * holatda ORDER_NOT_PAYABLE.
   */
  async resolveOrder(orderId: string, type?: PaymeOrderType): Promise<ResolvedOrder> {
    const resolved = await this.findOrder(orderId, type);
    if (!resolved) {
      throw PaymeErrors.orderNotFound();
    }
    const { type: resolvedType, info } = resolved;

    if (info.status === paidStatusFor(resolvedType)) {
      throw PaymeErrors.orderAlreadyPaid();
    }
    if (info.status !== pendingStatusFor(resolvedType)) {
      throw PaymeErrors.orderNotPayable();
    }
    if (await this.isNoLongerPayable(resolvedType, orderId)) {
      throw PaymeErrors.orderNotPayable();
    }

    return {
      type: resolvedType,
      userId: info.userId,
      amountSom: info.amountSom,
      fiscal: this.buildFiscalItem(info.title, info.mxikCode, info.packageCode, info.vatPercent),
    };
  }

  /**
   * Buyurtmani topadi. `type` berilsa faqat o'sha jadvaldan; berilmasa avval
   * xarid (book), topilmasa obuna (subscription) jadvalidan qidiradi.
   * UUID'lar jadvallar bo'ylab takrorlanmaydi, shuning uchun aniqlash xavfsiz.
   */
  private async findOrder(
    orderId: string,
    type?: PaymeOrderType,
  ): Promise<{ type: PaymeOrderType; info: PaymentInfo } | null> {
    if (type === PaymeOrderType.BOOK) {
      const info = await this.purchases.getPaymentInfo(orderId);
      return info ? { type, info } : null;
    }
    if (type === PaymeOrderType.SUBSCRIPTION) {
      const info = await this.subscriptions.getPaymentInfo(orderId);
      return info ? { type, info } : null;
    }
    if (type === PaymeOrderType.GIFT) {
      const info = await this.gifts.getPaymentInfo(orderId);
      return info ? { type, info } : null;
    }
    // type berilmagan — avto-aniqlash
    const bookInfo = await this.purchases.getPaymentInfo(orderId);
    if (bookInfo) {
      return { type: PaymeOrderType.BOOK, info: bookInfo };
    }
    const subInfo = await this.subscriptions.getPaymentInfo(orderId);
    if (subInfo) {
      return { type: PaymeOrderType.SUBSCRIPTION, info: subInfo };
    }
    const giftInfo = await this.gifts.getPaymentInfo(orderId);
    if (giftInfo) {
      return { type: PaymeOrderType.GIFT, info: giftInfo };
    }
    return null;
  }

  /**
   * Fiskalizatsiya elementini quradi (buyurtma qiymati → global default).
   * MXIK va package_code ikkalasi ham topilmasa `undefined` (chek `detail`siz).
   */
  private buildFiscalItem(
    title: string,
    mxikCode: string | null,
    packageCode: string | null,
    vatPercent: number | null,
  ): FiscalItem | undefined {
    const mxik = mxikCode ?? this.fiscalDefault.mxik;
    const pkg = packageCode ?? this.fiscalDefault.packageCode;
    if (!mxik || !pkg) {
      return undefined;
    }
    return {
      title,
      mxikCode: mxik,
      packageCode: pkg,
      vatPercent: vatPercent ?? this.fiscalDefault.vatPercent,
    };
  }

  /**
   * **Mijoz yo'li** uchun buyurtmani yechadi: egalik (`userId`), `PENDING`
   * holati va Q11 (Gold xarid qilingandan keyin ma'nosiz buyurtma)
   * tekshiriladi.
   *
   * `resolveOrder` dan farqi — **auditoriyasi**: u webhook uchun va
   * `PaymeError` tashlaydi (Payme JSON-RPC kodini kutadi), bu esa mijoz
   * so'rovi uchun va HTTP xatolari tashlaydi. Checkout URL yo'li ham,
   * saqlangan karta bilan to'lov yo'li ham **shu yagona** tekshiruvdan
   * o'tadi: ikki joyda takrorlansa, biri yangilanmasdan qolib ketardi.
   *
   * Xatolar ataylab bir xil (`payme.order_not_found`): boshqa odamning
   * buyurtmasi bor-yo'qligi oshkor bo'lmasin.
   */
  async resolveOwnedPendingOrder(
    userId: string,
    type: PaymeOrderType,
    orderId: string,
  ): Promise<OwnedPendingOrder> {
    const resolved = await this.findOrder(orderId, type);
    if (!resolved || resolved.info.userId !== userId) {
      throw new ForbiddenException('payme.order_not_found');
    }
    const { info } = resolved;
    if (info.status !== pendingStatusFor(type)) {
      throw new ForbiddenException('payme.order_not_payable');
    }
    if (await this.isNoLongerPayable(type, orderId)) {
      throw new ForbiddenException('payme.order_not_payable');
    }
    // Buyurtma Gold xarid qilinishidan **oldin** yaratilgan bo'lishi
    // mumkin — o'shanda `subscribe` dagi tekshiruv o'tib ketgan, lekin
    // to'lov paytida xarid allaqachon ma'nosiz (Q11).
    // `409 DOWNGRADE_NOT_ALLOWED`.
    if (type === PaymeOrderType.SUBSCRIPTION) {
      await this.subscriptions.assertSubscriptionPayable(userId, orderId);
    }

    this.assertWithinChargeLimit(info.amountSom, type, orderId);

    return {
      amountSom: info.amountSom,
      title: info.title,
      fiscal: this.buildFiscalItem(info.title, info.mxikCode, info.packageCode, info.vatPercent),
    };
  }

  /**
   * Summa sinov chegarasidan oshmaganini tekshiradi.
   *
   * Nega kerak: Payme test kabineti yo'q muhitlarda sinov **haqiqiy
   * kassada va haqiqiy kartada** bo'ladi. "Kichik summa bilan
   * sinaymiz" degan kelishuv umidga tayanadi — jadvalda esa 299 999
   * so'mlik tarif turadi va bitta noto'g'ri bosish shuni yechadi.
   *
   * Chegara `PAYME_MAX_CHARGE_SOM` bilan yoqiladi va **chek
   * yaratilishidan oldin** ishlaydi, ya'ni Payme tomonida ham hech
   * narsa qolmaydi. Productionda berilmaydi.
   *
   * Uchala yo'l ham shu tekshiruvdan o'tadi: checkout sahifasi,
   * saqlangan karta bilan to'lov va avtomatik yangilash.
   */
  private assertWithinChargeLimit(amountSom: number, type: PaymeOrderType, orderId: string): void {
    if (!this.maxChargeSom || amountSom <= this.maxChargeSom) {
      return;
    }
    this.logger.warn(
      `To'lov rad etildi (sinov chegarasi): ${type} ${orderId} — ` +
        `${amountSom} so'm > ${this.maxChargeSom} so'm`,
    );
    throw new BadRequestException({
      code: 'PAYME_AMOUNT_OVER_TEST_LIMIT',
      message: 'payme.amount_over_test_limit',
    });
  }

  /**
   * Buyurtma hali bajarilmaganmi — ya'ni `PENDING` da turganmi. Tiklash
   * (`POST /subscriptions/restore`) shu orqali "to'lov tushgan, lekin
   * buyurtma faollashmagan" holatni aniqlaydi. Buyurtma topilmasa `false`.
   */
  async isAwaitingFulfillment(type: PaymeOrderType, orderId: string): Promise<boolean> {
    const resolved = await this.findOrder(orderId, type);
    return resolved !== null && resolved.info.status === pendingStatusFor(type);
  }

  /** Buyurtmani to'langan deb belgilaydi (fulfillment). Idempotent. */
  async markPaid(type: PaymeOrderType, orderId: string, txnId: string): Promise<void> {
    if (type === PaymeOrderType.BOOK) {
      await this.purchases.markPaidByProvider(orderId, txnId);
    } else if (type === PaymeOrderType.GIFT) {
      await this.gifts.markPaidByProvider(orderId, txnId);
    } else {
      await this.subscriptions.activateByProvider(orderId, txnId);
    }
  }

  /**
   * Obuna yong'oqi berilganini kafolatlaydi (§6).
   *
   * Faollashtirish idempotent, ya'ni takroriy webhook ikkinchi
   * marta navbatga qo'ymaydi — Redis birinchi urinishda yo'q
   * bo'lsa mukofot yo'qolib ketardi. Tiklash yo'li shuni to'g'rilaydi.
   */
  async ensureAcorns(type: PaymeOrderType, orderId: string, userId: string): Promise<void> {
    if (type !== PaymeOrderType.SUBSCRIPTION) {
      return;
    }
    await this.subscriptions.ensureSubscriptionAcorns(userId, orderId);
  }

  /**
   * To'lanmagan buyurtmaning promokodini bo'shatadi.
   *
   * Payme `CreateTransaction` dan keyin `CancelTransaction` yuborsa
   * (foydalanuvchi bekor qildi, kartada pul yetmadi, 12 soat o'tdi),
   * buyurtmaning o'zi `PENDING` bo'lib qolaveradi — pul o'tmagani
   * uchun unga tegilmaydi. Lekin promokod band bo'lib turardi va
   * aksiya limiti to'lanmagan savatlar bilan tugab ketardi.
   *
   * Idempotent: faqat `PENDING` foydalanishga ta'sir qiladi.
   */
  async releasePromo(orderId: string): Promise<void> {
    await this.promos.markFailed(orderId);
  }

  /** To'langan buyurtmani bekor qiladi (qaytarish). Idempotent. */
  async revoke(type: PaymeOrderType, orderId: string): Promise<void> {
    if (type === PaymeOrderType.BOOK) {
      await this.purchases.revokeByProvider(orderId);
    } else if (type === PaymeOrderType.GIFT) {
      await this.gifts.revokeByProvider(orderId);
    } else {
      await this.subscriptions.deactivateByProvider(orderId);
    }
  }
}
