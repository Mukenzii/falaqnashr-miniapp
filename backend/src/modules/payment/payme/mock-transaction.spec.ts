import { PaymeOrderType } from './payme-order-type.enum';
import { PaymeTransactionState } from './payme-transaction-state.enum';
import { MOCK_PAYME_ID_PREFIX, recordMockPayment } from './mock-transaction';

/**
 * Mobil feedback #6: mock tasdiqlash obunani faollashtirar, lekin
 * `payme_transactions` ga hech narsa yozmasdi — to'lov tarixi va
 * chek shu jadvaldan quriladi, ya'ni stagingda ikkala ekran ham
 * bo'sh qolardi (Payme stagingda yo'q).
 */
describe('recordMockPayment', () => {
  const makeManager = () => {
    const saved: Record<string, unknown>[] = [];
    return {
      saved,
      manager: {
        create: (_entity: unknown, row: Record<string, unknown>) => row,
        save: jest.fn(async (row: Record<string, unknown>) => {
          saved.push(row);
          return row;
        }),
      } as never,
    };
  };

  it('bajarilgan tranzaksiya yozadi', async () => {
    const { saved, manager } = makeManager();

    await recordMockPayment(manager, {
      orderType: PaymeOrderType.SUBSCRIPTION,
      orderId: 'o-1',
      userId: 'u-1',
      amountSom: 30_000,
    });

    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      orderType: PaymeOrderType.SUBSCRIPTION,
      orderId: 'o-1',
      userId: 'u-1',
      state: PaymeTransactionState.COMPLETED,
    });
  });

  /** Payme summalari **tiyinda**. */
  it("summa tiyinga o'giriladi", async () => {
    const { saved, manager } = makeManager();

    await recordMockPayment(manager, {
      orderType: PaymeOrderType.BOOK,
      orderId: 'o-1',
      userId: 'u-1',
      amountSom: 19_999,
    });

    expect(saved[0].amount).toBe(1_999_900);
  });

  /**
   * Haqiqiy Payme id si hech qachon `mock-` bilan boshlanmaydi,
   * ya'ni webhook bu qatorni o'ziniki deb topa olmaydi.
   */
  it('`paymeId` mock deb belgilanadi va takrorlanmaydi', async () => {
    const { saved, manager } = makeManager();

    await recordMockPayment(manager, {
      orderType: PaymeOrderType.BOOK,
      orderId: 'o-1',
      userId: 'u-1',
      amountSom: 1,
    });
    await recordMockPayment(manager, {
      orderType: PaymeOrderType.BOOK,
      orderId: 'o-2',
      userId: 'u-1',
      amountSom: 1,
    });

    expect(saved[0].paymeId).toMatch(/^mock-[0-9a-f-]{36}$/);
    expect(saved[0].paymeId).not.toBe(saved[1].paymeId);
  });

  /**
   * Chekdagi "Amal muddati" bo'limi `sub.txnId === txn.paymeId`
   * shartida ko'rsatiladi, shuning uchun chaqiruvchi id ni bilishi
   * kerak — aks holda sanalar bo'sh chiqar va stagingda chekni
   * sinab bo'lmasdi.
   */
  it('yaratilgan `paymeId` qaytariladi', async () => {
    const { saved, manager } = makeManager();

    const id = await recordMockPayment(manager, {
      orderType: PaymeOrderType.SUBSCRIPTION,
      orderId: 'o-1',
      userId: 'u-1',
      amountSom: 1,
    });

    expect(id).toBe(saved[0].paymeId);
    expect(id.startsWith(MOCK_PAYME_ID_PREFIX)).toBe(true);
  });

  it("vaqtlar to'ldiriladi (tarix tartibi uchun)", async () => {
    const { saved, manager } = makeManager();
    const before = Date.now();

    await recordMockPayment(manager, {
      orderType: PaymeOrderType.BOOK,
      orderId: 'o-1',
      userId: 'u-1',
      amountSom: 1,
    });

    expect(saved[0].createTime as number).toBeGreaterThanOrEqual(before);
    expect(saved[0].performTime).toBe(saved[0].createTime);
  });
});
