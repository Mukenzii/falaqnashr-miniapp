import { Logger } from '@nestjs/common';
import { Repository } from 'typeorm';
import { PaymeReconcileService } from './payme-reconcile.service';
import { PaymeTransaction } from './payme-transaction.entity';
import { PaymeTransactionState } from './payme-transaction-state.enum';
import { PaymeOrderType } from './payme-order-type.enum';
import { PaymeOrderService } from './payme-order.service';

describe('PaymeReconcileService.restoreUserOrders', () => {
  const txnFind = jest.fn();
  const isAwaitingFulfillment = jest.fn();
  const markPaid = jest.fn();
  let service: PaymeReconcileService;
  /** Ataylab keltirilgan xatolar test chiqishini ifloslantirmasin. */
  let logError: jest.SpyInstance;
  let logWarn: jest.SpyInstance;

  const txn = (over: Partial<PaymeTransaction> = {}): PaymeTransaction =>
    ({
      paymeId: 'pm-1',
      orderType: PaymeOrderType.SUBSCRIPTION,
      orderId: 'o-1',
      userId: 'u1',
      state: PaymeTransactionState.COMPLETED,
      ...over,
    }) as PaymeTransaction;

  /** Subscribe API cheklari — bu testlarda yo'q (0 tiklandi). */
  const restoreUserReceipts = jest.fn();

  beforeEach(() => {
    jest.resetAllMocks();
    restoreUserReceipts.mockResolvedValue(0);
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    logWarn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    service = new PaymeReconcileService(
      { find: txnFind } as unknown as Repository<PaymeTransaction>,
      { isAwaitingFulfillment, markPaid } as unknown as PaymeOrderService,
      { restoreUserReceipts } as never,
    );
  });

  afterEach(() => {
    logError.mockRestore();
    logWarn.mockRestore();
  });

  it("faqat bajarilgan tranzaksiyalar va faqat shu foydalanuvchi o'qiladi", async () => {
    txnFind.mockResolvedValue([]);

    await service.restoreUserOrders('u1');

    expect(txnFind).toHaveBeenCalledWith({
      where: { userId: 'u1', state: PaymeTransactionState.COMPLETED },
      order: { createTime: 'ASC' },
    });
  });

  it("to'langan, lekin faollashmagan buyurtma faollashtiriladi", async () => {
    txnFind.mockResolvedValue([txn()]);
    isAwaitingFulfillment.mockResolvedValue(true);

    expect(await service.restoreUserOrders('u1')).toBe(1);
    expect(markPaid).toHaveBeenCalledWith(PaymeOrderType.SUBSCRIPTION, 'o-1', 'pm-1');
  });

  it('allaqachon faollashgan buyurtmaga tegilmaydi (idempotentlik)', async () => {
    txnFind.mockResolvedValue([txn()]);
    isAwaitingFulfillment.mockResolvedValue(false);

    expect(await service.restoreUserOrders('u1')).toBe(0);
    expect(markPaid).not.toHaveBeenCalled();
  });

  it('kitob xaridi ham tiklanadi', async () => {
    txnFind.mockResolvedValue([txn({ orderType: PaymeOrderType.BOOK, orderId: 'b-1' })]);
    isAwaitingFulfillment.mockResolvedValue(true);

    expect(await service.restoreUserOrders('u1')).toBe(1);
    expect(markPaid).toHaveBeenCalledWith(PaymeOrderType.BOOK, 'b-1', 'pm-1');
  });

  it("bitta buyurtmadagi xato qolganlarini to'xtatmaydi", async () => {
    txnFind.mockResolvedValue([
      txn({ paymeId: 'pm-1', orderId: 'o-1' }),
      txn({ paymeId: 'pm-2', orderId: 'o-2' }),
      txn({ paymeId: 'pm-3', orderId: 'o-3' }),
    ]);
    isAwaitingFulfillment.mockResolvedValue(true);
    markPaid.mockImplementation(async (_type: PaymeOrderType, orderId: string) => {
      if (orderId === 'o-2') throw new Error('poyga: webhook ulgurdi');
    });

    // Yiqilgani sanalmaydi, lekin uchinchisi baribir tiklanadi.
    expect(await service.restoreUserOrders('u1')).toBe(2);
    expect(markPaid).toHaveBeenCalledTimes(3);
    expect(logError).toHaveBeenCalled();
  });

  it("tekshiruvdagi xato ham qolganlarini to'xtatmaydi", async () => {
    txnFind.mockResolvedValue([
      txn({ paymeId: 'pm-1', orderId: 'o-eski' }),
      txn({ paymeId: 'pm-2', orderId: 'o-2' }),
    ]);
    // Birinchisining tarifi o'chirilgan — getPaymentInfo 404 tashlaydi.
    isAwaitingFulfillment.mockImplementation(async (_type: PaymeOrderType, orderId: string) => {
      if (orderId === 'o-eski') throw new Error('subscription_plan.not_found');
      return true;
    });

    expect(await service.restoreUserOrders('u1')).toBe(1);
    expect(markPaid).toHaveBeenCalledWith(PaymeOrderType.SUBSCRIPTION, 'o-2', 'pm-2');
    expect(logError).toHaveBeenCalled();
  });

  it("tranzaksiyasi yo'q foydalanuvchi uchun 0", async () => {
    txnFind.mockResolvedValue([]);

    expect(await service.restoreUserOrders('u1')).toBe(0);
    expect(markPaid).not.toHaveBeenCalled();
  });
});
