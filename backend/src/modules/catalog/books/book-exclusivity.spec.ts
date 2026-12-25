import { BookExclusivityService } from './book-exclusivity.service';
import { BooksService } from './books.service';
import { Book } from './book.entity';
import { BookAccessType } from './book-access-type.enum';
import { AccessService } from '@modules/access/access.service';
import { BookStatus } from './book-status.enum';
import { BookFormat } from './book-format.enum';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateBookDto } from './dto/create-book.dto';
import { UpdateBookDto } from './dto/update-book.dto';

/** Eksklyuziv kitob 1 oydan keyin obunaga o'tadi (B6, taqdimot 3.2). */
describe('Eksklyuziv kitob → obuna', () => {
  describe('soatlik o‘tkazish', () => {
    it('vaqti kelganlarni o‘tkazadi va keshini tozalaydi', async () => {
      const query = jest.fn().mockResolvedValue([[{ id: 'b1', slug: 'kitob' }], 1]);
      const invalidate = jest.fn();
      const service = new BookExclusivityService({ query } as never, { invalidate } as never);
      const now = new Date('2027-01-15T00:00:00Z');

      await expect(service.moveDueToSubscription(now)).resolves.toBe(1);

      expect(query.mock.calls[0][1]).toEqual(['SUBSCRIPTION', 'PURCHASE', now]);
      expect(invalidate).toHaveBeenCalledWith({ id: 'b1', slug: 'kitob' });
    });

    it('hech narsa bo‘lmasa — 0, kesh tegilmaydi', async () => {
      const invalidate = jest.fn();
      const service = new BookExclusivityService(
        { query: jest.fn().mockResolvedValue([[], 0]) } as never,
        { invalidate } as never,
      );

      await expect(service.moveDueToSubscription()).resolves.toBe(0);
      expect(invalidate).not.toHaveBeenCalled();
    });
  });

  describe('saqlashda', () => {
    const apply = (book: Partial<Book>, now: Date) => {
      (
        Object.create(BooksService.prototype) as {
          applyDueSubscriptionMove(b: Book, n: Date): void;
        }
      ).applyDueSubscriptionMove(book as Book, now);
      return book;
    };
    const exclusive = (from: string) =>
      ({
        accessType: BookAccessType.PURCHASE,
        price: 19_999,
        ebookPrice: 12_000,
        audioPrice: 16_000,
        subscriptionFrom: new Date(from),
      }) as Partial<Book>;

    it('sana o‘tgan — darhol obunaga, narxlar tozalanadi', () => {
      const book = apply(exclusive('2027-01-01T00:00:00Z'), new Date('2027-01-02T00:00:00Z'));

      expect(book).toMatchObject({
        accessType: 'SUBSCRIPTION',
        price: null,
        ebookPrice: null,
        audioPrice: null,
      });
    });

    it('sana kelmagan — sotuvda qoladi', () => {
      const book = apply(exclusive('2027-02-01T00:00:00Z'), new Date('2027-01-02T00:00:00Z'));

      expect(book).toMatchObject({ accessType: 'PURCHASE', price: 19_999 });
    });
  });

  it('obunaga o‘tgan kitobni sotib olgan odam obunasiz ham ochadi (muddatsiz)', async () => {
    const hasPaid = jest.fn().mockResolvedValue(true);
    const access = new AccessService(
      { hasPaid } as never,
      { getActiveExpiryForFormat: jest.fn(), getActive: jest.fn() } as never,
      {} as never,
      { get: () => [] } as never,
    );
    const book = {
      id: 'b1',
      status: BookStatus.PUBLISHED,
      accessType: BookAccessType.SUBSCRIPTION,
    } as Book;

    await expect(access.resolveAccess('u1', book, BookFormat.AUDIO)).resolves.toEqual({
      allowed: true,
      accessExpiresAt: null,
      grantedBy: 'PURCHASE',
    });
    expect(hasPaid).toHaveBeenCalledWith('u1', 'b1', BookFormat.AUDIO);
  });

  describe('admin tahriri (code review)', () => {
    const applyEdit = (book: Partial<Book>, dto: UpdateBookDto) => {
      const service = Object.create(BooksService.prototype) as {
        applyAccessAndPricing(b: Book, d: UpdateBookDto): void;
        applyDueSubscriptionMove(b: Book, n?: Date): void;
      };
      service.applyAccessAndPricing(book as Book, dto);
      service.applyDueSubscriptionMove(book as Book);
      return book;
    };
    const moved = () =>
      ({
        accessType: BookAccessType.SUBSCRIPTION,
        price: null,
        subscriptionFrom: new Date('2026-01-15T00:00:00Z'),
      }) as Partial<Book>;

    it('o‘tgan kitobni oddiy tahrir qilish sanani o‘chirmaydi (tarix)', () => {
      const book = applyEdit(moved(), { title: { uz: 'Yangi nom' } } as UpdateBookDto);

      expect(book.subscriptionFrom).toEqual(new Date('2026-01-15T00:00:00Z'));
    });

    it('qaytadan sotuvga chiqarish ishlaydi (eski sana uni qaytarib yubormaydi)', () => {
      const book = applyEdit(moved(), {
        accessType: BookAccessType.PURCHASE,
        price: 25_000,
      } as UpdateBookDto);

      expect(book).toMatchObject({ accessType: 'PURCHASE', price: 25_000, subscriptionFrom: null });
    });
  });

  describe('sana formati', () => {
    const errors = (subscriptionFrom: string) =>
      validateSync(
        plainToInstance(CreateBookDto, {
          title: { uz: 'K' },
          editions: [{ format: 'EBOOK' }],
          price: 1000,
          subscriptionFrom,
        }),
      ).filter((e) => e.property === 'subscriptionFrom');

    it('kalendar sanasi qabul qilinadi', () => {
      expect(errors('2027-01-15')).toHaveLength(0);
      expect(errors('2027-01-15T00:00:00+05:00')).toHaveLength(0);
    });

    it('hafta/yil kuni ko‘rinishi va mavjud bo‘lmagan sana rad etiladi (500 emas, 400)', () => {
      expect(errors('2027-W03')).not.toHaveLength(0);
      expect(errors('2027-015')).not.toHaveLength(0);
      expect(errors('2027-02-30')).not.toHaveLength(0);
    });
  });
});
