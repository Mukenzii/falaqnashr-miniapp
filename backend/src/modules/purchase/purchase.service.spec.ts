import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource, Not, Repository } from 'typeorm';
import { Book } from '@modules/catalog/books/book.entity';
import { BookAccessType } from '@modules/catalog/books/book-access-type.enum';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { PaymentProvider } from '@modules/payment/payment-provider.interface';
import { Purchase } from './purchase.entity';
import { PurchaseStatus } from './purchase-status.enum';
import { PurchaseService } from './purchase.service';

/** Promokod xizmati — bu testlar chegirmasiz oqimni tekshiradi. */
const promoStub = () =>
  ({ reserve: jest.fn(), markPaid: jest.fn(), markRefunded: jest.fn() }) as never;

/**
 * `create` buyurtmani tranzaksiyada yozadi (promokod band qilish
 * bilan bitta commit) — mock `manager` o'sha repo mock'lariga
 * yo'naltiradi.
 */
const txDataSource = (save: jest.Mock) =>
  ({
    transaction: async (cb: (m: unknown) => unknown) =>
      cb({
        create: (_entity: unknown, row: unknown) => row,
        save: (row: unknown) => save(row),
      }),
  }) as unknown as DataSource;

/** `PurchaseService.create` — buyurtma boshlash yo'llari. */
describe('PurchaseService.create', () => {
  const purchaseFindOne = jest.fn();
  const purchaseCount = jest.fn();
  const purchaseFind = jest.fn();
  const purchaseSave = jest.fn();
  const bookFindOne = jest.fn();
  let service: PurchaseService;

  const book = {
    id: 'b1',
    status: BookStatus.PUBLISHED,
    accessType: BookAccessType.PURCHASE,
    price: 25_000,
  } as Book;

  beforeEach(() => {
    jest.resetAllMocks();
    bookFindOne.mockResolvedValue(book);
    // Hali to'langan xaridi yo'q.
    purchaseCount.mockResolvedValue(0);
    purchaseFind.mockResolvedValue([]);
    purchaseFindOne.mockResolvedValue(null);
    purchaseSave.mockImplementation(async (row: Purchase) => ({ ...row, id: 'new-id' }));

    service = new PurchaseService(
      {
        findOne: purchaseFindOne,
        count: purchaseCount,
        find: purchaseFind,
        create: (row: Partial<Purchase>) => row,
        save: purchaseSave,
      } as unknown as Repository<Purchase>,
      { findOne: bookFindOne } as unknown as Repository<Book>,
      {} as PaymentProvider,
      txDataSource(purchaseSave),
      promoStub(),
    );
  });

  it('kutib turgani bo‘lmasa yangi PENDING yaratiladi', async () => {
    const dto = await service.create('u1', { bookId: 'b1' });

    expect(dto.status).toBe(PurchaseStatus.PENDING);
    expect(purchaseSave.mock.calls[0][0]).toMatchObject({
      userId: 'u1',
      bookId: 'b1',
      amount: 25_000,
      status: PurchaseStatus.PENDING,
    });
  });

  it('allaqachon to‘langan kitob — 400, takroriy tekshiruvga bormaydi', async () => {
    purchaseFind.mockResolvedValue([{ id: 'p0', format: null }]);

    await expect(service.create('u1', { bookId: 'b1' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(purchaseFindOne).not.toHaveBeenCalled();
  });

  it('chop etilmagan kitob — 404', async () => {
    bookFindOne.mockResolvedValue(null);

    await expect(service.create('u1', { bookId: 'b1' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

/**
 * `GET /purchases/me` — **egalik holati** (ilova kitobga kirishni
 * shundan biladi), to'lov urinishlari jurnali emas.
 */
describe('PurchaseService.listMine', () => {
  const find = jest.fn();
  let service: PurchaseService;

  beforeEach(() => {
    jest.resetAllMocks();
    find.mockResolvedValue([]);
    service = new PurchaseService(
      { find } as unknown as Repository<Purchase>,
      {} as Repository<Book>,
      {} as PaymentProvider,
      {} as DataSource,
      promoStub(),
    );
  });

  it("tashlab ketilgan `PENDING` urinishlar ro'yxatga tushmaydi (#3)", async () => {
    await service.listMine('u1');

    expect(find).toHaveBeenCalledWith({
      where: { userId: 'u1', status: Not(PurchaseStatus.PENDING) },
      order: { createdAt: 'DESC' },
    });
  });

  it('`FAILED` qoladi — muvaffaqiyatsiz urinish foydalanuvchi uchun ma‘noli', async () => {
    find.mockResolvedValue([
      { id: 'p1', userId: 'u1', bookId: 'b1', amount: 1000, status: PurchaseStatus.FAILED },
      { id: 'p2', userId: 'u1', bookId: 'b2', amount: 2000, status: PurchaseStatus.PAID },
    ] as Purchase[]);

    const list = await service.listMine('u1');

    expect(list.map((p) => p.status)).toEqual([PurchaseStatus.FAILED, PurchaseStatus.PAID]);
  });
});
