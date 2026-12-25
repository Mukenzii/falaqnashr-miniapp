import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, Like, Not, Repository } from 'typeorm';
import { PaymeTransaction } from './payme-transaction.entity';
import { MOCK_PAYME_ID_PREFIX } from './mock-transaction';
import { PaymeTransactionState } from './payme-transaction-state.enum';
import { PaymeOrderType } from './payme-order-type.enum';
import { PaymeOrderService } from './payme-order.service';
import { PaymeErrors } from './payme-error';
import {
  PaymeAccount,
  PaymeCheckOrCreateParams,
  PaymeIdParams,
  PaymeStatementParams,
} from './dto/payme-rpc.dto';
import {
  PaymeCancelReason,
  PaymeMethod,
  TIYIN_PER_SOM,
  TRANSACTION_TIMEOUT_MS,
} from './payme.constants';

/**
 * Payme Merchant API JSON-RPC metodlarini bajaradi. Har metod natija obyektini
 * qaytaradi yoki `PaymeError` tashlaydi (controller uni JSON-RPC error'ga
 * aylantiradi). Holat o'zgarishlari `pessimistic_write` qulf ostida (idempotent,
 * double-perform/cancel himoyasi).
 */
@Injectable()
export class PaymeMerchantService {
  private readonly logger = new Logger(PaymeMerchantService.name);

  constructor(
    @InjectRepository(PaymeTransaction)
    private readonly repo: Repository<PaymeTransaction>,
    private readonly orders: PaymeOrderService,
    private readonly dataSource: DataSource,
  ) {}

  /** Metodni nomiga qarab tegishli ishlovchiga yo'naltiradi. */
  handle(method: string, params: Record<string, unknown>): Promise<Record<string, unknown>> {
    switch (method) {
      case PaymeMethod.CHECK_PERFORM:
        return this.checkPerform(params as PaymeCheckOrCreateParams);
      case PaymeMethod.CREATE:
        return this.create(params as PaymeCheckOrCreateParams);
      case PaymeMethod.PERFORM:
        return this.perform(params as PaymeIdParams);
      case PaymeMethod.CANCEL:
        return this.cancel(params as PaymeIdParams);
      case PaymeMethod.CHECK:
        return this.check(params as PaymeIdParams);
      case PaymeMethod.GET_STATEMENT:
        return this.getStatement(params as PaymeStatementParams);
      default:
        throw PaymeErrors.methodNotFound();
    }
  }

  // ── Metodlar ────────────────────────────────────────────────────────────

  private async checkPerform(params: PaymeCheckOrCreateParams): Promise<Record<string, unknown>> {
    const { orderId, type } = this.parseAccount(params.account);
    const order = await this.orders.resolveOrder(orderId, type);
    this.assertAmount(params.amount, order.amountSom);

    const result: Record<string, unknown> = { allow: true };
    // Fiskalizatsiya (soliq cheki) — MXIK+package sozlangan bo'lsa detail qo'shiladi.
    if (order.fiscal) {
      result.detail = {
        receipt_type: 0,
        items: [
          {
            title: order.fiscal.title,
            price: order.amountSom * TIYIN_PER_SOM,
            count: 1,
            code: order.fiscal.mxikCode,
            package_code: order.fiscal.packageCode,
            vat_percent: order.fiscal.vatPercent,
          },
        ],
      };
    }
    return result;
  }

  private async create(params: PaymeCheckOrCreateParams): Promise<Record<string, unknown>> {
    const paymeId = params.id ?? '';
    const existing = await this.repo.findOne({ where: { paymeId } });

    if (existing) {
      if (existing.state !== PaymeTransactionState.CREATED) {
        throw PaymeErrors.cannotPerform();
      }
      if (this.isExpired(existing)) {
        await this.expire(existing.id);
        throw PaymeErrors.cannotPerform();
      }
      return {
        create_time: existing.createTime,
        transaction: existing.id,
        state: existing.state,
      };
    }

    const { orderId, type } = this.parseAccount(params.account);
    const order = await this.orders.resolveOrder(orderId, type);
    this.assertAmount(params.amount, order.amountSom);
    await this.assertNoActiveTransaction(order.type, orderId);

    const entity = await this.repo.save(
      this.repo.create({
        paymeId,
        orderType: order.type,
        orderId,
        userId: order.userId,
        amount: params.amount,
        state: PaymeTransactionState.CREATED,
        createTime: params.time ?? this.now(),
      }),
    );

    return { create_time: entity.createTime, transaction: entity.id, state: entity.state };
  }

  /**
   * `PerformTransaction` — to'lov bajarildi.
   *
   * **Tartib muhim va ataylab shunday:** avval tranzaksiya `COMPLETED` deb
   * yozilib commit qilinadi, **keyin** buyurtma faollashtiriladi. Ilgari
   * teskari edi — faollashtirish yiqilsa butun tranzaksiya orqaga qaytar va
   * "Payme to'lovni bajardi" faktining yagona yozuvi yo'qolardi: qator
   * `CREATED` da qolib, tashlab ketilgan kassadan farq qilmay qolardi. Payme
   * qayta urinishdan to'xtasa, pul olingan-u buyurtma abadiy `PENDING` da
   * qolardi va buni tuzatishning yo'li yo'q edi.
   *
   * Endi yozuv saqlanadi, shuning uchun buyurtmani keyin tuzatish mumkin:
   * Payme qayta so'rasa — `COMPLETED` shoxi faollashtirishni qayta urinadi
   * (`markPaid` idempotent); so'ramasa — foydalanuvchi "Obunani tiklash"
   * (`POST /subscriptions/restore`) bilan o'zi tuzatadi.
   */
  private async perform(params: PaymeIdParams): Promise<Record<string, unknown>> {
    const { tx, alreadyCompleted } = await this.dataSource.transaction(async (manager) => {
      const tx = await manager.findOne(PaymeTransaction, {
        where: { paymeId: params.id ?? '' },
        lock: { mode: 'pessimistic_write' },
      });
      if (!tx) {
        throw PaymeErrors.transactionNotFound();
      }
      if (tx.state === PaymeTransactionState.COMPLETED) {
        // Qayta so'rov — holat o'zgarmaydi, lekin pastda faollashtirish
        // yana bir marta uriniladi (oldingi urinish yiqilgan bo'lishi mumkin).
        return { tx, alreadyCompleted: true };
      }
      if (tx.state !== PaymeTransactionState.CREATED) {
        throw PaymeErrors.cannotPerform();
      }
      if (this.isExpired(tx)) {
        tx.state = PaymeTransactionState.CANCELLED;
        tx.reason = PaymeCancelReason.TIMEOUT;
        tx.cancelTime = this.now();
        await manager.save(tx);
        throw PaymeErrors.cannotPerform();
      }
      // Create va Perform orasida buyurtma to'lab bo'lmaydigan bo'lib
      // qolgan bo'lishi mumkin (kirish narxi — `assertStillPayable`).
      // Tranzaksiya `CREATED` da qoladi, Payme uni bekor qiladi.
      await this.orders.assertStillPayable(tx.orderType, tx.orderId, manager);

      tx.state = PaymeTransactionState.COMPLETED;
      tx.performTime = this.now();
      await manager.save(tx);
      return { tx, alreadyCompleted: false };
    });

    if (alreadyCompleted) {
      // Protokol: allaqachon bajarilgan tranzaksiyaga Payme muvaffaqiyat
      // kutadi. Shuning uchun qayta urinishdagi xato yutiladi — buyurtma
      // `PENDING` da qoladi va tiklash orqali tuzatiladi.
      try {
        await this.orders.markPaid(tx.orderType, tx.orderId, tx.paymeId);
      } catch (error) {
        this.logger.error(
          `Qayta PerformTransaction'da faollashtirish yiqildi: ` +
            `${tx.orderType} ${tx.orderId} (payme ${tx.paymeId})`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    } else {
      // Birinchi marta: xato Payme'ga qaytadi va u qayta urinadi. Yuqoridagi
      // `COMPLETED` yozuvi esa o'z joyida qoladi — tiklash shunga tayanadi.
      await this.orders.markPaid(tx.orderType, tx.orderId, tx.paymeId);
    }

    return { transaction: tx.id, perform_time: tx.performTime, state: tx.state };
  }

  private cancel(params: PaymeIdParams): Promise<Record<string, unknown>> {
    return this.dataSource.transaction(async (manager) => {
      const tx = await manager.findOne(PaymeTransaction, {
        where: { paymeId: params.id ?? '' },
        lock: { mode: 'pessimistic_write' },
      });
      if (!tx) {
        throw PaymeErrors.transactionNotFound();
      }
      if (
        tx.state === PaymeTransactionState.CANCELLED ||
        tx.state === PaymeTransactionState.CANCELLED_AFTER_COMPLETE
      ) {
        return { transaction: tx.id, cancel_time: tx.cancelTime, state: tx.state };
      }

      if (tx.state === PaymeTransactionState.COMPLETED) {
        await this.orders.revoke(tx.orderType, tx.orderId);
        tx.state = PaymeTransactionState.CANCELLED_AFTER_COMPLETE;
      } else {
        // To'lanmagan buyurtma: qatorning o'ziga tegilmaydi (pul
        // o'tmagan), lekin promokod bo'shatiladi — aks holda aksiya
        // limiti bekor qilingan savatlar bilan tugab ketardi.
        await this.orders.releasePromo(tx.orderId);
        tx.state = PaymeTransactionState.CANCELLED;
      }
      tx.reason = params.reason ?? null;
      tx.cancelTime = this.now();
      await manager.save(tx);
      return { transaction: tx.id, cancel_time: tx.cancelTime, state: tx.state };
    });
  }

  private async check(params: PaymeIdParams): Promise<Record<string, unknown>> {
    const tx = await this.repo.findOne({ where: { paymeId: params.id ?? '' } });
    if (!tx) {
      throw PaymeErrors.transactionNotFound();
    }
    return {
      create_time: tx.createTime,
      perform_time: tx.performTime,
      cancel_time: tx.cancelTime,
      transaction: tx.id,
      state: tx.state,
      reason: tx.reason ?? null,
    };
  }

  private async getStatement(params: PaymeStatementParams): Promise<Record<string, unknown>> {
    const from = params.from ?? 0;
    const to = params.to ?? this.now();
    // **Mock qatorlar chiqarib tashlanadi.** Hisob-kitob oraliq
    // bo'yicha o'qiladi (`paymeId` bo'yicha emas), shuning uchun
    // mock tasdiqlash yozgan qator ham bu ro'yxatga tushar va
    // Payme o'zida yo'q tranzaksiyani ko'rib, hisob-kitobda
    // nomuvofiqlik topardi. Mock yo'li dev/test da ochiq, lekin
    // o'sha muhitga haqiqiy Payme kassasi ulangan bo'lishi mumkin.
    const txs = await this.repo.find({
      where: {
        createTime: Between(from, to),
        paymeId: Not(Like(`${MOCK_PAYME_ID_PREFIX}%`)),
      },
      order: { createTime: 'ASC' },
    });
    return {
      transactions: txs.map((tx) => ({
        id: tx.paymeId,
        time: tx.createTime,
        amount: tx.amount,
        account: { order_id: tx.orderId, type: tx.orderType },
        create_time: tx.createTime,
        perform_time: tx.performTime,
        cancel_time: tx.cancelTime,
        transaction: tx.id,
        state: tx.state,
        reason: tx.reason ?? null,
      })),
    };
  }

  // ── Yordamchilar ─────────────────────────────────────────────────────────

  /**
   * `account` maydonlarini tekshirib normallashtiradi. `order_id` majburiy;
   * `type` ixtiyoriy (Payme kassa faqat `order_id` bilan ochilishi mumkin) —
   * berilsa tekshiriladi, aks holda `order_id` bo'yicha avto-aniqlanadi.
   */
  private parseAccount(account?: PaymeAccount): { orderId: string; type?: PaymeOrderType } {
    const orderId = account?.order_id;
    if (!orderId) {
      throw PaymeErrors.orderNotFound('order_id');
    }
    const typeRaw = account?.type;
    if (typeRaw && !Object.values(PaymeOrderType).includes(typeRaw as PaymeOrderType)) {
      throw PaymeErrors.orderNotFound('type');
    }
    return { orderId, type: typeRaw as PaymeOrderType | undefined };
  }

  /** Payme summasi (tiyin) buyurtma summasiga (so'm→tiyin) mos kelishini tekshiradi. */
  private assertAmount(received: number | undefined, expectedSom: number): void {
    if (received !== expectedSom * TIYIN_PER_SOM) {
      throw PaymeErrors.invalidAmount();
    }
  }

  /** Buyurtmada boshqa faol (CREATED/COMPLETED) tranzaksiya bo'lmasligini tekshiradi. */
  private async assertNoActiveTransaction(type: PaymeOrderType, orderId: string): Promise<void> {
    const active = await this.repo.findOne({
      where: [
        { orderType: type, orderId, state: PaymeTransactionState.CREATED },
        { orderType: type, orderId, state: PaymeTransactionState.COMPLETED },
      ],
    });
    if (!active) {
      return;
    }
    if (active.state === PaymeTransactionState.COMPLETED) {
      throw PaymeErrors.orderAlreadyPaid();
    }
    throw PaymeErrors.orderHasActiveTransaction();
  }

  /** CREATED tranzaksiya muddati (12 soat) o'tganmi. */
  private isExpired(tx: PaymeTransaction): boolean {
    return this.now() - tx.createTime > TRANSACTION_TIMEOUT_MS;
  }

  /** Muddati o'tgan CREATED tranzaksiyani bekor qiladi (reason 4). */
  private async expire(id: string): Promise<void> {
    await this.repo.update(id, {
      state: PaymeTransactionState.CANCELLED,
      reason: PaymeCancelReason.TIMEOUT,
      cancelTime: this.now(),
    });
  }

  private now(): number {
    return Date.now();
  }
}
