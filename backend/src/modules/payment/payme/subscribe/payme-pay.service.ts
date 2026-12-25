import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Not, Repository } from 'typeorm';
import { FiscalItem, PaymeOrderService } from '../payme-order.service';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { PaymeOrderType } from '../payme-order-type.enum';
import { TIYIN_PER_SOM } from '../payme.constants';
import { PaymeCard } from './payme-card.entity';
import { PaymeCardsService } from './payme-cards.service';
import { PaymeReceipt } from './payme-receipt.entity';
import { PaymeReceiptState, isReceiptFinal, isReceiptPaid } from './payme-subscribe.constants';
import {
  PaymeReceiptItem,
  PaymeSubscribeClient,
  PaymeSubscribeError,
} from './payme-subscribe.client';
import {
  PAYME_QUEUE,
  RECEIPT_POLL_ATTEMPTS,
  RECEIPT_POLL_BACKOFF_MS,
  RECEIPT_POLL_JOB,
  ReceiptPollJobData,
  receiptPollJobId,
} from './payme-subscribe.queue';
import { isUniqueViolation } from './unique-violation';
import { PaymePayResultDto, PayWithCardDto } from './dto/payme-pay.dto';

/**
 * Saqlangan karta bilan ilova ichida to'lov (Subscribe API).
 *
 * Yagona javobgarligi — **chek hayot tsiklini** buyurtma bilan
 * bog'lash: chek yaratish, to'lash, holatini kuzatish va to'langanda
 * buyurtmani faollashtirish. Karta seyfi `PaymeCardsService` da,
 * buyurtma qoidalari `PaymeOrderService` da qoladi.
 *
 * ── Nega tartib aynan shunday ──
 *
 * 1. Payme'da chek yaratiladi;
 * 2. chek **bizda** yoziladi;
 * 3. holatni so'rash ishi navbatga qo'yiladi (kechiktirilgan);
 * 4. keyin to'lov qilinadi.
 *
 * Uchinchi qadam — sug'urta: shundan keyingi **har qanday** nosozlik
 * (javob yo'qolishi, jarayonning qayta ishga tushishi, bazadagi
 * uzilish) tuzatiladi, chunki chek id'si bizda va holatini qayta
 * so'rash mumkin. Teskari tartibda "pul yechildi, obuna faollashmadi"
 * holati jimgina qolib ketardi.
 */
@Injectable()
export class PaymePayService {
  private readonly logger = new Logger(PaymePayService.name);

  constructor(
    @InjectRepository(PaymeReceipt)
    private readonly receipts: Repository<PaymeReceipt>,
    private readonly cards: PaymeCardsService,
    private readonly client: PaymeSubscribeClient,
    private readonly orders: PaymeOrderService,
    // Avtomatik yangilash bayrog'i uchun (`autoRenew: true`).
    // `SubscriptionsModule` allaqachon import qilingan, aylanma
    // bog'liqlik yo'q — `PaymeCardsService` ham shu servisni oladi.
    private readonly subscriptions: SubscriptionsService,
    @InjectQueue(PAYME_QUEUE)
    private readonly queue: Queue,
  ) {}

  /** Saqlangan karta bilan buyurtmani to'laydi. */
  async pay(userId: string, dto: PayWithCardDto): Promise<PaymePayResultDto> {
    if (dto.autoRenew === true && dto.type !== PaymeOrderType.SUBSCRIPTION) {
      // Kitob xaridida yangilanadigan narsa yo'q. Jimgina e'tiborsiz
      // qoldirilsa ilova "avtomatik yangilash yoqildi" deb
      // ko'rsatardi — ya'ni yana yolg'on holat.
      // `code` — qo'shni throw'lar bilan bir xil shaklda
      // (`PAYME_CARD_REQUIRED`, `PAYME_CARD_NOT_RECURRENT`): ilova
      // xatoni `code` bo'yicha ajratadi, tarjima qilingan matn
      // bo'yicha emas.
      throw new BadRequestException({
        code: 'PAYME_AUTO_RENEW_SUBSCRIPTION_ONLY',
        message: 'payme.auto_renew_subscription_only',
      });
    }
    const card = await this.resolveCard(userId, dto.cardId);

    // Takroriy so'rov (ilova tugmani ikki marta bossa yoki tarmoq
    // uzilib qayta yuborsa) yangi chek yaratmasligi kerak.
    const existing = await this.findReusableReceipt(userId, dto.type, dto.orderId);
    if (existing) {
      await this.syncAutoRenewIntent(existing, dto);
      return this.resume(existing, card);
    }

    const order = await this.orders.resolveOwnedPendingOrder(userId, dto.type, dto.orderId);
    const amountTiyin = order.amountSom * TIYIN_PER_SOM;

    const created = await this.client.receiptsCreate({
      amountTiyin,
      // Payme kabinetidagi account maydonlari — Merchant API yo'li bilan
      // bir xil, shunda hisobotda ikki protokol bir ko'rinishda chiqadi.
      account: { order_id: dto.orderId, type: dto.type },
      description: order.title,
      items: fiscalItems(order.fiscal, order.title, amountTiyin),
    });

    let receipt: PaymeReceipt;
    try {
      receipt = await this.receipts.save(
        this.receipts.create({
          receiptId: created._id,
          orderType: dto.type,
          orderId: dto.orderId,
          userId,
          cardId: card.id,
          amount: amountTiyin,
          state: created.state,
          // Ustun defaultlari **bazada**, `create()` ularni qo'ymaydi —
          // ya'ni yozilgandan keyin ham xotiradagi obyektda `undefined`
          // bo'lib qolardi va javobga `isPaid: undefined` chiqardi.
          isFulfilled: false,
          payTime: 0,
          cancelTime: 0,
          autoRenewRequested: dto.autoRenew === true,
        }),
      );
    } catch (err) {
      // Yuqoridagi "o'qib, keyin yozish" tekshiruvi parallel so'rovni
      // **ushlamaydi**: ikkisi ham "chek yo'q" deb o'qiydi. Yagona
      // ishonchli hakam — `UQ_payme_receipts_live_order` cheklovi.
      // Shu yerda to'xtash muhim: `receipts.pay` hali chaqirilmagan,
      // ya'ni pul yechilmagan. Payme'da yaratilgan chekimiz
      // to'lanmagan holda qoladi (zarari yo'q).
      if (isUniqueViolation(err, 'UQ_payme_receipts_live_order')) {
        const winner = await this.findReusableReceipt(userId, dto.type, dto.orderId);
        if (winner) {
          this.logger.warn(
            `Parallel to'lov so'rovi: ${dto.type} ${dto.orderId} — mavjud chek davom ettirildi`,
          );
          return this.resume(winner, card);
        }
      }
      throw err;
    }

    await this.schedulePoll(receipt.receiptId);
    return this.charge(receipt, card);
  }

  /**
   * Mavjud chekni davom ettiradi.
   *
   * Chek `CREATED` (0) da qolgan bo'lsa — to'lovga urinish Payme'ga
   * yetmagan yoki javobi yo'qolgan. Foydalanuvchi qayta bosganda
   * **o'sha chek** bo'yicha qayta urinamiz; aks holda buyurtma
   * "kutilmoqda" holatida abadiy qolib ketardi.
   *
   * Bu ikki marta pul yechmaydi: chek — bir martalik to'lov obyekti,
   * to'langanidan keyin uni qayta to'lab bo'lmaydi.
   *
   * **Holat so'rash ishi (`settleByReceiptId`) esa hech qachon
   * to'lamaydi** — faqat so'raydi. To'lovni boshlash huquqi ikki
   * joyda: foydalanuvchi so'rovi va yangilash skaneri
   * (`SubscriptionRenewalService`). Shunda "kutilmoqda" holatidagi
   * chek fon ishining qayta urinishlarida jimgina qayta to'lanib
   * ketmaydi.
   */
  private async resume(receipt: PaymeReceipt, card: PaymeCard): Promise<PaymePayResultDto> {
    try {
      await this.settle(receipt, card);
    } catch (err) {
      // Holatni so'rab bo'lmadi (Payme javob bermadi) yoki
      // faollashtirish yiqildi. Pul holati **noma'lum**, shuning uchun
      // javob "kutilmoqda": ilova polling qiladi, navbatdagi ish va
      // tiklash yo'li esa qayta urinadi. 500 qaytarish shartnomani
      // (`isPending`) buzardi.
      this.logger.error(
        `Mavjud chek (${receipt.receiptId}) yakunlanmadi: ${err instanceof Error ? err.message : String(err)}`,
      );
      return result(receipt);
    }

    if (receipt.isFulfilled !== true && receipt.state === PaymeReceiptState.CREATED) {
      return this.charge(receipt, card);
    }
    return result(receipt);
  }

  /**
   * Takroriy so'rovda `autoRenew` niyatini chekka qayta yozadi.
   *
   * **Nega kerak.** `autoRenewRequested` faqat chek yaratilganda
   * yoziladi, takroriy so'rov esa mavjud chekni davom ettiradi
   * (`resume`). Ya'ni tuzatishsiz ikki tomonlama xato bo'lardi:
   * tugmachani o'chiq holda to'lab, keyin yoqib qayta bosgan
   * foydalanuvchiga bayroq **qo'yilmasdi** (ilova esa "yoqildi"
   * deb ko'rsatardi), yoqiq holda to'lab keyin o'chirgan
   * foydalanuvchidan esa keyingi davrda **pul yechilardi**.
   * Ikkinchisi og'irroq, shuning uchun oxirgi so'rov ustun turadi.
   *
   * Faqat **yakunlanmagan** chekda: buyurtma allaqachon
   * faollashtirilgan bo'lsa bayroq ham qo'yilib bo'lgan va uni
   * o'zgartirish `PATCH /subscriptions/me/auto-renew` ning ishi.
   */
  private async syncAutoRenewIntent(receipt: PaymeReceipt, dto: PayWithCardDto): Promise<void> {
    const wanted = dto.autoRenew === true;
    if (receipt.isFulfilled || receipt.autoRenewRequested === wanted) {
      return;
    }
    receipt.autoRenewRequested = wanted;
    await this.receipts.save(receipt);
  }

  /** Chekni to'laydi va natijani qaytaradi. */
  private async charge(receipt: PaymeReceipt, card: PaymeCard): Promise<PaymePayResultDto> {
    // Token `try` dan **tashqarida** ochiladi: shifr kaliti almashtirilgan
    // yoki yozuv buzilgan bo'lsa bu **lokal** muammo va Payme'ga hech
    // narsa yuborilmagan. `try` ichida bo'lsa, u "javob olinmadi" deb
    // belgilanib, "pul yechilgan bo'lishi mumkin" degan yolg'on javob
    // qaytarardi.
    const token = this.cards.token(card);

    // **Chek kartasi to'lanadigan karta bilan moslanadi.**
    // `receipt.cardId` chek yaratilganda yoziladi, lekin takroriy
    // so'rovda (`resume`) foydalanuvchi **boshqa** karta berishi
    // mumkin — masalan birinchisida limit yetmagan. Yangilanmasa
    // ikki narsa buzilardi: moliyaviy yozuv pul kelmagan kartani
    // ko'rsatardi va avtomatik yangilash ham **o'sha** kartaga
    // bog'lanardi, ya'ni keyingi davrda foydalanuvchi ataylab voz
    // kechgan kartadan yechilardi.
    if (receipt.cardId !== card.id) {
      receipt.cardId = card.id;
    }

    try {
      const paid = await this.client.receiptsPay(receipt.receiptId, token, {
        // Anti-fraud uchun ichki identifikator. Telefon yoki ism
        // yuborilmaydi — Payme'da karta egasi ma'lumoti allaqachon bor.
        id: receipt.userId,
      });
      receipt.state = paid.state;
      receipt.payTime = paid.pay_time ?? 0;
      receipt.cancelTime = paid.cancel_time ?? 0;
    } catch (err) {
      if (err instanceof PaymeSubscribeError) {
        // Payme to'lovni rad etdi. Holatni **o'ylab topmaymiz**: xato
        // kodlari hujjatda ro'yxatlanmagan, ya'ni "xato kelsa pul
        // yechilmagan" degan xulosa asossiz. Agar shu yerda chekni
        // `CANCELLED` deb belgilasak, u navbatdagi ish va tiklash
        // ro'yxatidan **chiqib ketardi** — bu esa aynan modul
        // qarshi kurashadigan holat: pul yechilgan, buyurtma
        // faollashmagan va hech kim sezmaydi.
        receipt.failure = clampFailure(err.rawMessage);
        await this.receipts.save(receipt);
        return this.afterRejection(receipt, card);
      }
      // Javob yo'qoldi (timeout, tarmoq). Pul yechilgan **bo'lishi
      // mumkin** — shuning uchun "xato" deb aytilmaydi: navbatdagi ish
      // holatni so'rab aniqlaydi.
      receipt.failure = clampFailure('javob olinmadi');
      await this.receipts.save(receipt);
      this.logger.warn(
        `receipts.pay javobi olinmadi (chek ${receipt.receiptId}) — holat so'raladi`,
      );
      return result(receipt);
    }

    await this.receipts.save(receipt);
    if (isReceiptPaid(receipt.state)) {
      try {
        await this.fulfill(receipt, card);
      } catch (err) {
        // Pul **yechildi**, faollashtirish esa yiqildi (baza uzilishi,
        // tarif o'chirilgan va h.k.). Foydalanuvchiga "xato" deyish
        // yolg'on bo'lardi: javob "kutilmoqda" bo'ladi va navbatdagi
        // ish faollashtirishni qayta urinadi.
        this.logger.error(
          `Chek ${receipt.receiptId} to'landi, lekin buyurtma faollashmadi`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    } else if (isReceiptFinal(receipt.state)) {
      throw declined();
    }
    return result(receipt);
  }

  /**
   * `receipts.pay` xato qaytargandan keyin **haqiqiy** holatni
   * aniqlaydi.
   *
   * Uchta natija: chek to'langan (faollashtiriladi), bekor qilingan
   * (402 — boshqa karta taklif qilinadi) yoki hali yurib turibdi
   * ("kutilmoqda"). Qo'shimcha so'rov narxi bor, lekin pul masalasida
   * taxminga tayanishdan arzon.
   */
  private async afterRejection(receipt: PaymeReceipt, card: PaymeCard): Promise<PaymePayResultDto> {
    try {
      await this.settle(receipt, card);
    } catch (err) {
      this.logger.error(
        `Rad etilgan chek (${receipt.receiptId}) holati aniqlanmadi: ${err instanceof Error ? err.message : String(err)}`,
      );
      return result(receipt);
    }

    if (receipt.state === PaymeReceiptState.CANCELLED) {
      throw declined();
    }
    return result(receipt);
  }

  /**
   * Mavjud chek holatini Payme'dan so'raydi va kerak bo'lsa buyurtmani
   * faollashtiradi. Navbatdagi ish ham, takroriy so'rov ham shu yerga
   * tushadi, ya'ni faollashtirish mantiqi **bitta**.
   */
  async settle(receipt: PaymeReceipt, card?: PaymeCard): Promise<PaymePayResultDto> {
    if (receipt.isFulfilled) {
      return result(receipt);
    }

    const state = await this.client.receiptsCheck(receipt.receiptId);
    if (state !== receipt.state) {
      receipt.state = state;
      await this.receipts.save(receipt);
    }

    if (isReceiptPaid(state)) {
      await this.fulfill(receipt, card);
    }
    return result(receipt);
  }

  /** Navbatdagi ish uchun: chekni id bo'yicha topib, holatini yakunlaydi. */
  async settleByReceiptId(receiptId: string): Promise<void> {
    const receipt = await this.receipts.findOne({ where: { receiptId } });
    if (!receipt) {
      this.logger.warn(`Chek topilmadi: ${receiptId}`);
      return;
    }
    if (receipt.isFulfilled || receipt.state === PaymeReceiptState.CANCELLED) {
      return;
    }

    const before = receipt.state;
    await this.settle(receipt);

    // Oraliq holatda qolsa — xato tashlab, BullMQ qayta urinsin.
    if (!isReceiptFinal(receipt.state)) {
      throw new Error(`Chek ${receiptId} hali oraliq holatda (${before} → ${receipt.state})`);
    }
  }

  /**
   * Foydalanuvchining **yakunlanmagan** cheklarini Payme'dan so'rab
   * yakunlaydi ("Obunani tiklash" tugmasi).
   *
   * Merchant API tiklashidan farqi — bu yerda tashqi so'rov **kerak**:
   * Subscribe API da natijani Payme bizga o'zi yubormaydi, biz so'rab
   * olamiz. Ro'yxat qisqa (odatda bo'sh), chunki faqat bu
   * foydalanuvchining tugallanmagan cheklari olinadi.
   *
   * Bittasidagi xato qolganlarini to'xtatmaydi.
   */
  async restoreUserReceipts(userId: string): Promise<number> {
    const pending = await this.receipts.find({
      where: { userId, isFulfilled: false, state: Not(PaymeReceiptState.CANCELLED) },
      order: { createdAt: 'ASC' },
    });

    let restored = 0;
    for (const receipt of pending) {
      try {
        const before = receipt.isFulfilled;
        await this.settle(receipt);
        if (!before && receipt.isFulfilled) {
          restored += 1;
          this.logger.warn(
            `Tiklandi (chek ${receipt.receiptId}): ${receipt.orderType} ${receipt.orderId}`,
          );
        }
      } catch (err) {
        this.logger.error(
          `Chek tiklanmadi (${receipt.receiptId}): ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    return restored;
  }

  /**
   * To'langan chek bo'yicha buyurtmani faollashtiradi. Idempotent:
   * `markPaid` ham, `ensureAcorns` ham ikkinchi chaqiruvda hech narsa
   * o'zgartirmaydi.
   */
  private async fulfill(receipt: PaymeReceipt, card?: PaymeCard): Promise<void> {
    await this.orders.markPaid(receipt.orderType, receipt.orderId, receipt.receiptId);
    await this.orders.ensureAcorns(receipt.orderType, receipt.orderId, receipt.userId);
    await this.armAutoRenew(receipt);
    receipt.isFulfilled = true;
    await this.receipts.save(receipt);
    if (card) {
      await this.cards.markUsed(card);
    }
  }

  /**
   * `autoRenew: true` so'ralgan bo'lsa bayroqni qo'yadi (mobil
   * taklifi 2026-11-07 §2a).
   *
   * **`markPaid` dan keyin** chaqiriladi: `setAutoRenew` bayroqni
   * amal qilayotgan **to'langan** obunaga qo'yadi
   * (`findAutoRenewTarget`), ya'ni obuna hali `PENDING` bo'lsa
   * mos qator topilmasdi.
   *
   * **Xatoga yiqilsa to'lov buzilmaydi.** Ataylab shunday: bu
   * yerdagi nosozlik "avtomatik yangilash yoqilmadi" degani, ya'ni
   * xavfsiz tomon — keyin pul yechilmaydi va foydalanuvchi uni
   * ilovadan bir bosishda yoqadi. Xato tashlansa esa `fulfill`
   * uzilib, **to'langan** buyurtma faollashmasdan qolardi: pul
   * ketgan, kitob yoki obuna yo'q. Shuning uchun log'ga yoziladi,
   * yuqoriga ko'tarilmaydi.
   *
   * `receipt.cardId` ishlatiladi, standart karta emas: pul aynan
   * shu kartadan yechilgan va keyingi yangilash ham shundan
   * bo'lishi kutiladi.
   *
   * Rozilik shartlari (karta hozir ham jonlimi, foydalanuvchi
   * orada boshqa tanlov qilmaganmi) **`SubscriptionsService` da** —
   * obuna qoidalari shu yerda emas, u yerda yashaydi
   * (`enableAutoRenewAfterPayment` izohiga qarang).
   */
  private async armAutoRenew(receipt: PaymeReceipt): Promise<void> {
    if (
      !receipt.autoRenewRequested ||
      receipt.orderType !== PaymeOrderType.SUBSCRIPTION ||
      !receipt.cardId
    ) {
      return;
    }
    try {
      const armed = await this.subscriptions.enableAutoRenewAfterPayment(
        receipt.userId,
        receipt.cardId,
      );
      if (!armed) {
        // Xato emas: karta o'chirilgan yoki foydalanuvchi orada
        // boshqa tanlov qilgan. Log kerak, chunki ilova "yoqildi"
        // deb kutadi va farqni faqat shu yozuv tushuntiradi.
        this.logger.warn(
          `Chek ${receipt.receiptId}: avtomatik yangilash yoqilmadi (karta yoki tanlov o'zgargan)`,
        );
      }
    } catch (err) {
      this.logger.error(
        `Chek ${receipt.receiptId}: avtomatik yangilash yoqilmadi — ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /**
   * Shu buyurtma uchun **qayta ishlatiladigan** chek: bekor qilinmagani.
   *
   * Bekor qilingan chek qayta ishlatilmaydi — foydalanuvchi boshqa karta
   * bilan qayta urinishi kerak. Egalik `userId` bilan cheklangan.
   */
  private findReusableReceipt(
    userId: string,
    type: PaymeOrderType,
    orderId: string,
  ): Promise<PaymeReceipt | null> {
    return this.receipts.findOne({
      where: {
        userId,
        orderType: type,
        orderId,
        state: Not(PaymeReceiptState.CANCELLED),
      },
      order: { createdAt: 'DESC' },
    });
  }

  /** Karta: berilgani (egalik tekshirib) yoki standarti. */
  private async resolveCard(userId: string, cardId?: string): Promise<PaymeCard> {
    if (!this.cards.enabled) {
      // Kalit yoki kassa sozlanmagan — Payme'da chek yaratib, keyin
      // tokenni ocholmay qolmaslik uchun shu yerda to'xtaymiz.
      throw new ServiceUnavailableException('payme.not_configured');
    }
    const card = cardId
      ? await this.cards.findOwned(userId, cardId)
      : await this.cards.findDefault(userId);

    if (!card) {
      throw new BadRequestException({
        code: 'PAYME_CARD_REQUIRED',
        message: 'payme.card_required',
      });
    }
    if (!card.isRecurrent) {
      throw new BadRequestException({
        code: 'PAYME_CARD_NOT_RECURRENT',
        message: 'payme.card_not_recurrent',
      });
    }
    return card;
  }

  /** Chek holatini so'rash ishini navbatga qo'yadi (xatosi to'lovni to'xtatmaydi). */
  private async schedulePoll(receiptId: string): Promise<void> {
    try {
      await this.queue.add(RECEIPT_POLL_JOB, { receiptId } satisfies ReceiptPollJobData, {
        jobId: receiptPollJobId(receiptId),
        delay: RECEIPT_POLL_BACKOFF_MS,
        attempts: RECEIPT_POLL_ATTEMPTS,
        backoff: { type: 'exponential', delay: RECEIPT_POLL_BACKOFF_MS },
        removeOnComplete: true,
      });
    } catch (err) {
      // Redis yo'q bo'lsa to'lov davom etadi: natija ko'pincha darhol
      // ma'lum bo'ladi, qolgani esa "Obunani tiklash" yo'lidan tiklanadi.
      this.logger.error(
        `Chek holati ishi navbatga qo'yilmadi (${receiptId}): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}

/** Fiskal chek elementi — buyurtmada MXIK va package bo'lsa. */
function fiscalItems(
  fiscal: FiscalItem | undefined,
  title: string,
  amountTiyin: number,
): PaymeReceiptItem[] | undefined {
  if (!fiscal) {
    return undefined;
  }
  return [
    {
      title: fiscal.title || title,
      price: amountTiyin,
      count: 1,
      code: fiscal.mxikCode,
      package_code: fiscal.packageCode,
      vat_percent: fiscal.vatPercent,
    },
  ];
}

/** To'lov rad etildi — 402, mashina o'qiydigan kod bilan. */
function declined(): HttpException {
  return new HttpException(
    { code: 'PAYME_PAYMENT_DECLINED', message: 'payme.payment_declined' },
    HttpStatus.PAYMENT_REQUIRED,
  );
}

/** Xato matnini ustun uzunligiga (300) sig'diradi. */
function clampFailure(message: string): string {
  return message.length > 300 ? `${message.slice(0, 297)}...` : message;
}

/**
 * Chek yozuvidan mijoz javobini quradi.
 *
 * `isPending` **faollashtirilganlikka** qaraydi, nafaqat chek holatiga:
 * chek to'langan, lekin buyurtma hali faollashmagan bo'lishi mumkin
 * (navbatdagi ish tuzatadi). Shunday holatda ham ilova polling qilishi
 * kerak, aks holda "to'landi-yu, obuna yo'q" ekranini ko'rsatardi.
 */
function result(receipt: PaymeReceipt): PaymePayResultDto {
  return {
    receiptId: receipt.receiptId,
    state: receipt.state,
    // `=== true`: eski yozuvda yoki `create()` dan keyin maydon
    // `undefined` bo'lib qolishi mumkin, javob esa aniq mantiqiy
    // qiymat bo'lishi kerak.
    isPaid: receipt.isFulfilled === true,
    isPending: receipt.isFulfilled !== true && receipt.state !== PaymeReceiptState.CANCELLED,
  };
}
