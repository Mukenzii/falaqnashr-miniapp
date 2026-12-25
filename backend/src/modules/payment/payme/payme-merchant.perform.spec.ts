import { Logger } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { PaymeMerchantService } from './payme-merchant.service';
import { PaymeTransaction } from './payme-transaction.entity';
import { PaymeTransactionState } from './payme-transaction-state.enum';
import { PaymeOrderType } from './payme-order-type.enum';
import { PaymeOrderService } from './payme-order.service';
import { PaymeError, PaymeErrors } from './payme-error';
import { PaymeMethod } from './payme.constants';

/**
 * `PerformTransaction` ning tartibi: tranzaksiya "bajarildi" deb YOZILIB
 * COMMIT bo'lgandan keyin buyurtma faollashtiriladi. Shu tartib tiklashning
 * (`POST /subscriptions/restore`) poydevori — teskari bo'lsa "pul olingan"
 * fakti faollashtirish yiqilganda orqaga qaytib yo'qolardi.
 */
describe('PaymeMerchantService — PerformTransaction tartibi', () => {
  const markPaid = jest.fn();
  const assertStillPayable = jest.fn();
  const managerFindOne = jest.fn();
  const managerSave = jest.fn();
  /** Haqiqiy commitga taqlid: tranzaksiya yiqilsa saqlanganlar bekor qiladi. */
  let committed: PaymeTransaction[];
  let service: PaymeMerchantService;

  const txRow = (over: Partial<PaymeTransaction> = {}): PaymeTransaction =>
    ({
      id: 'row-1',
      paymeId: 'pm-1',
      orderType: PaymeOrderType.SUBSCRIPTION,
      orderId: 'o-1',
      userId: 'u1',
      amount: 4199880,
      state: PaymeTransactionState.CREATED,
      createTime: Date.now(),
      performTime: 0,
      cancelTime: 0,
      ...over,
    }) as PaymeTransaction;

  const perform = () => service.handle(PaymeMethod.PERFORM, { id: 'pm-1' });

  beforeEach(() => {
    jest.resetAllMocks();
    committed = [];
    const dataSource = {
      transaction: async (run: (m: unknown) => Promise<unknown>) => {
        const staged: PaymeTransaction[] = [];
        const manager = {
          findOne: managerFindOne,
          save: async (row: PaymeTransaction) => {
            staged.push(row);
            return managerSave(row) ?? row;
          },
        };
        // `run` yiqilsa bu qatorga yetib kelinmaydi — staged yozuvlar
        // commit bo'lmaydi, ya'ni rollback.
        const result = await run(manager);
        committed.push(...staged);
        return result;
      },
    } as unknown as DataSource;
    service = new PaymeMerchantService(
      {} as Repository<PaymeTransaction>,
      { markPaid, assertStillPayable } as unknown as PaymeOrderService,
      dataSource,
    );
  });

  it('muvaffaqiyatli oqimda COMPLETED qaytadi va buyurtma faollashadi', async () => {
    managerFindOne.mockResolvedValue(txRow());

    const result = await perform();

    expect(result).toMatchObject({ state: PaymeTransactionState.COMPLETED });
    expect(markPaid).toHaveBeenCalledWith(PaymeOrderType.SUBSCRIPTION, 'o-1', 'pm-1');
  });

  it('faollashtirish yiqilsa ham COMPLETED yozuvi SAQLANADI', async () => {
    managerFindOne.mockResolvedValue(txRow());
    markPaid.mockRejectedValue(new Error('tarif topilmadi'));

    await expect(perform()).rejects.toThrow('tarif topilmadi');

    // Asosiy shart: yozuv commit bo'lgan, ya'ni tiklash uni ko'radi.
    expect(committed).toHaveLength(1);
    expect(committed[0].state).toBe(PaymeTransactionState.COMPLETED);
    expect(committed[0].performTime).toBeGreaterThan(0);
  });

  it("Payme qayta so'rasa faollashtirish yana uriniladi (markPaid idempotent)", async () => {
    managerFindOne.mockResolvedValue(
      txRow({ state: PaymeTransactionState.COMPLETED, performTime: 1_700_000_000_000 }),
    );

    const result = await perform();

    expect(result).toMatchObject({
      state: PaymeTransactionState.COMPLETED,
      perform_time: 1_700_000_000_000,
    });
    // Birinchi urinish yiqilgan bo'lishi mumkin — shuning uchun qayta chaqiriladi.
    expect(markPaid).toHaveBeenCalledTimes(1);
    // Holat o'zgarmaydi: qayta yozilmaydi.
    expect(managerSave).not.toHaveBeenCalled();
  });

  it("qayta so'rovda faollashtirish yiqilsa ham Payme muvaffaqiyat oladi", async () => {
    // Protokol: allaqachon bajarilgan tranzaksiyaga xato qaytarib bo'lmaydi.
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    managerFindOne.mockResolvedValue(
      txRow({ state: PaymeTransactionState.COMPLETED, performTime: 1_700_000_000_000 }),
    );
    markPaid.mockRejectedValue(new Error('tarif topilmadi'));

    await expect(perform()).resolves.toMatchObject({
      state: PaymeTransactionState.COMPLETED,
    });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("birinchi urinishdagi xato esa Payme'ga qaytadi (u qayta urinadi)", async () => {
    managerFindOne.mockResolvedValue(txRow());
    markPaid.mockRejectedValue(new Error('baza yiqildi'));

    await expect(perform()).rejects.toThrow('baza yiqildi');
  });

  it('tranzaksiya topilmasa faollashtirishga borilmaydi', async () => {
    managerFindOne.mockResolvedValue(null);

    await expect(perform()).rejects.toBeInstanceOf(PaymeError);
    expect(markPaid).not.toHaveBeenCalled();
  });

  it('bekor qilingan tranzaksiya bajarilmaydi', async () => {
    managerFindOne.mockResolvedValue(txRow({ state: PaymeTransactionState.CANCELLED }));

    await expect(perform()).rejects.toBeInstanceOf(PaymeError);
    expect(markPaid).not.toHaveBeenCalled();
  });

  it("muddati o'tgan tranzaksiya bekor qilinadi, buyurtma faollashmaydi", async () => {
    managerFindOne.mockResolvedValue(txRow({ createTime: Date.now() - 50 * 60 * 60 * 1000 }));

    await expect(perform()).rejects.toBeInstanceOf(PaymeError);
    expect(markPaid).not.toHaveBeenCalled();
  });

  it('Create va Perform orasida to‘lab bo‘lmaydigan bo‘lgan buyurtma BAJARILMAYDI', async () => {
    // Kirish narxli buyurtma: Payme sahifalari oldindan ochilib, keyin
    // ketma-ket tasdiqlansa, har biri arzon narxda o'tib ketardi.
    managerFindOne.mockResolvedValue(txRow());
    assertStillPayable.mockRejectedValue(PaymeErrors.orderNotPayable());

    await expect(perform()).rejects.toBeInstanceOf(PaymeError);

    // `COMPLETED` yozilmadi, buyurtma faollashmadi — Payme bekor qiladi.
    expect(committed).toHaveLength(0);
    expect(markPaid).not.toHaveBeenCalled();
  });
});
