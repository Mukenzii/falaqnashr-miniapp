import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaymeTransaction } from './payme-transaction.entity';
import { PaymeTransactionState } from './payme-transaction-state.enum';
import { PaymeOrderService } from './payme-order.service';
import { PaymePayService } from './subscribe/payme-pay.service';

/**
 * To'langan, lekin faollashmagan buyurtmalarni tiklash (§3.31).
 *
 * Nega kerak: Payme `PerformTransaction` webhook'i bizga yetib kelmasligi
 * mumkin (tarmoq uzilishi, deploy paytidagi qayta ishga tushish). Shunda
 * `payme_transactions` da tranzaksiya `COMPLETED` bo'ladi, lekin buyurtma
 * `PENDING` da qolib ketadi — foydalanuvchi pulini to'lab, obunasini
 * ko'rmaydi. Tiklash shu ikki manbani solishtiradi.
 *
 * Merchant API yo'lida Payme'ga tashqi so'rov yuborilmaydi: holat
 * allaqachon o'zimizdagi jadvalda, u yerga faqat Payme'ning o'zi yozadi.
 * Subscribe API (saqlangan karta) yo'lida esa so'rov **kerak** — natijani
 * Payme o'zi yubormaydi, biz `receipts.check` bilan olamiz.
 */
@Injectable()
export class PaymeReconcileService {
  private readonly logger = new Logger(PaymeReconcileService.name);

  constructor(
    @InjectRepository(PaymeTransaction)
    private readonly txnRepo: Repository<PaymeTransaction>,
    private readonly orders: PaymeOrderService,
    private readonly subscribePay: PaymePayService,
  ) {}

  /**
   * Foydalanuvchining bajarilgan tranzaksiyalarini ko'rib chiqadi va
   * faollashmagan buyurtmalarni faollashtiradi. Faollashtirilgan buyurtmalar
   * sonini qaytaradi.
   *
   * Idempotent: ikkinchi chaqiruvda tiklanadigan buyurtma qolmaydi va `0`
   * qaytadi. Bitta buyurtmadagi xato qolganlarini to'xtatmaydi — aks holda
   * bitta buzuq yozuv butun tiklashni bloklab qo'yardi.
   */
  async restoreUserOrders(userId: string): Promise<number> {
    const completed = await this.txnRepo.find({
      where: { userId, state: PaymeTransactionState.COMPLETED },
      order: { createTime: 'ASC' },
    });

    // Saqlangan karta bilan qilingan to'lovlar ham shu tugmadan
    // tiklanadi: foydalanuvchi uchun ikki protokol bitta "Tiklash".
    // Ikkisi **mustaqil**: Subscribe yo'lidagi xato (Payme javob
    // bermasligi, bazadagi uzilish) Merchant yo'lini to'xtatmasligi
    // kerak — ilgari bu yerda `restored = 0` turardi va Merchant
    // tiklashi har doim ishlardi.
    let restored = 0;
    try {
      restored = await this.subscribePay.restoreUserReceipts(userId);
    } catch (error) {
      this.logger.error(
        `Subscribe API cheklarini tiklash muvaffaqiyatsiz (user ${userId})`,
        error instanceof Error ? error.stack : String(error),
      );
    }
    for (const txn of completed) {
      try {
        // Tekshiruv ham `try` ichida: `getPaymentInfo` tarifni `findById`
        // bilan o'qiydi va tarif o'chirilgan bo'lsa 404 tashlaydi — bitta
        // eski buyurtma butun tiklashni to'xtatib qo'ymasin.
        if (!(await this.orders.isAwaitingFulfillment(txn.orderType, txn.orderId))) {
          // Buyurtma faol: faollashtirish kerak emas, lekin obuna
          // yong'oqi navbatga qo'yilmagan bo'lishi mumkin (§6).
          await this.orders.ensureAcorns(txn.orderType, txn.orderId, userId);
          continue;
        }
        await this.orders.markPaid(txn.orderType, txn.orderId, txn.paymeId);
        restored++;
        this.logger.warn(
          `Tiklandi: ${txn.orderType} ${txn.orderId} (payme ${txn.paymeId}, user ${userId}) — ` +
            "webhook yetib kelmagan bo'lishi mumkin",
        );
      } catch (error) {
        // Masalan ayni paytda webhook ham faollashtirib yuborgan bo'lsa,
        // yoki buyurtma tarifi o'chirilgan bo'lsa.
        this.logger.error(
          `Tiklash muvaffaqiyatsiz: ${txn.orderType} ${txn.orderId} (payme ${txn.paymeId})`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
    return restored;
  }
}
