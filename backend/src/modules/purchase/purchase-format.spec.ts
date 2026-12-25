import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Book } from '@modules/catalog/books/book.entity';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { BookAccessType } from '@modules/catalog/books/book-access-type.enum';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { PurchaseFormat } from '@modules/catalog/books/purchase-format.enum';
import { priceForFormat, purchaseCovers } from '@modules/catalog/books/book-pricing';
import { PurchaseService } from './purchase.service';
import { Purchase } from './purchase.entity';

/**
 * Format bo'yicha narx (B5, taqdimot 3.1): elektron 12 000, audio
 * 16 000, ikkalasi 19 999. Eski xaridlar ikkala formatni ochadi.
 */
describe('Kitob: format bo‘yicha narx va egalik', () => {
  const both = [{ format: BookFormat.EBOOK }, { format: BookFormat.AUDIO }];
  const book = {
    id: 'b1',
    status: BookStatus.PUBLISHED,
    accessType: BookAccessType.PURCHASE,
    price: 19_999,
    ebookPrice: 12_000,
    audioPrice: 16_000,
    editions: both,
  } as unknown as Book;

  describe('narx', () => {
    it('har format o‘z narxida, `BOTH` — `price`', () => {
      expect(priceForFormat(book, PurchaseFormat.BOTH)).toBe(19_999);
      expect(priceForFormat(book, PurchaseFormat.EBOOK)).toBe(12_000);
      expect(priceForFormat(book, PurchaseFormat.AUDIO)).toBe(16_000);
    });

    it('narxi qo‘yilmagan yoki nashri yo‘q format — sotilmaydi', () => {
      expect(priceForFormat({ ...book, audioPrice: null }, PurchaseFormat.AUDIO)).toBeNull();
      expect(
        priceForFormat({ ...book, editions: [{ format: BookFormat.EBOOK }] }, PurchaseFormat.AUDIO),
      ).toBeNull();
    });
  });

  describe('kirish', () => {
    it('eski xarid (format yo‘q) va `BOTH` — ikkalasini ochadi', () => {
      expect(purchaseCovers(null, BookFormat.AUDIO)).toBe(true);
      expect(purchaseCovers(PurchaseFormat.BOTH, BookFormat.EBOOK)).toBe(true);
    });

    it('elektron xarid audioni ochmaydi', () => {
      expect(purchaseCovers(PurchaseFormat.EBOOK, BookFormat.EBOOK)).toBe(true);
      expect(purchaseCovers(PurchaseFormat.EBOOK, BookFormat.AUDIO)).toBe(false);
    });
  });

  describe('xarid', () => {
    function build(owned: Array<PurchaseFormat | null> = [], target: Book = book) {
      const save = jest.fn(async (row: Partial<Purchase>) => ({ id: 'p-new', ...row }));
      const reserve = jest.fn().mockResolvedValue({
        promoCodeId: 'promo-1',
        orderAmount: 12_000,
        discountAmount: 2_000,
        finalAmount: 10_000,
      });
      const service = new PurchaseService(
        {
          find: jest.fn().mockResolvedValue(owned.map((format, i) => ({ id: `p${i}`, format }))),
        } as unknown as Repository<Purchase>,
        { findOne: jest.fn().mockResolvedValue(target) } as unknown as Repository<Book>,
        {} as never,
        {
          transaction: async (cb: (m: unknown) => unknown) =>
            cb({ create: (_e: unknown, row: object) => row, save }),
        } as never,
        { reserve } as never,
      );
      return { service, save, reserve };
    }

    it('formatsiz (v1) — `BOTH`, kitob narxida', async () => {
      const { service, save } = build();

      const dto = await service.create('u1', { bookId: 'b1' });

      expect(save.mock.calls[0][0]).toMatchObject({ amount: 19_999, format: 'BOTH' });
      expect(dto.format).toBe('BOTH');
    });

    it('elektron variant — 12 000', async () => {
      const { service, save } = build();

      await service.create('u1', { bookId: 'b1', format: PurchaseFormat.EBOOK });

      expect(save.mock.calls[0][0]).toMatchObject({ amount: 12_000, format: 'EBOOK' });
    });

    it('promokod format narxidan hisoblanadi', async () => {
      const { service, reserve, save } = build();

      await service.create('u1', {
        bookId: 'b1',
        format: PurchaseFormat.EBOOK,
        promoCode: 'FALAQ10',
      });

      expect(reserve.mock.calls[0][1]).toMatchObject({ format: 'EBOOK', targetId: 'b1' });
      expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 10_000 }));
    });

    it('alohida sotilmaydigan format — `400 format_not_sold`', async () => {
      const { service } = build([], { ...book, audioPrice: null } as Book);

      await expect(
        service.create('u1', { bookId: 'b1', format: PurchaseFormat.AUDIO }),
      ).rejects.toThrow('purchase.format_not_sold');
    });

    it('elektron bor — audio olinadi, lekin "ikkalasi" emas (ikki marta to‘lamasin)', async () => {
      const { service, save } = build([PurchaseFormat.EBOOK]);

      await service.create('u1', { bookId: 'b1', format: PurchaseFormat.AUDIO });
      expect(save.mock.calls[0][0]).toMatchObject({ amount: 16_000 });

      await expect(
        service.create('u1', { bookId: 'b1', format: PurchaseFormat.BOTH }),
      ).rejects.toThrow('purchase.buy_missing_format');
      await expect(
        service.create('u1', { bookId: 'b1', format: PurchaseFormat.EBOOK }),
      ).rejects.toThrow('purchase.already_owned');
    });

    it('eski xarid egasi hech qaysi formatni qayta sotib ololmaydi', async () => {
      const { service } = build([null]);

      await expect(
        service.create('u1', { bookId: 'b1', format: PurchaseFormat.AUDIO }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('bitta formatli kitob: o‘sha format olingan bo‘lsa `BOTH` ham — egasi', async () => {
      const ebookOnly = { ...book, editions: [{ format: BookFormat.EBOOK }] } as unknown as Book;
      const { service } = build([PurchaseFormat.EBOOK], ebookOnly);

      await expect(
        service.create('u1', { bookId: 'b1', format: PurchaseFormat.BOTH }),
      ).rejects.toThrow('purchase.already_owned');
    });

    it('faqat formatlar bo‘yicha narxlangan kitob (`price` bo‘sh) — format sotiladi', async () => {
      const { service, save } = build([], { ...book, price: null } as unknown as Book);

      await service.create('u1', { bookId: 'b1', format: PurchaseFormat.AUDIO });
      expect(save.mock.calls[0][0]).toMatchObject({ amount: 16_000 });

      await expect(service.create('u1', { bookId: 'b1' })).rejects.toThrow(
        'purchase.price_missing',
      );
    });

    it('o‘chirilgan (nofaol) nashr sotilmaydi va "ikkalasi" hisobiga kirmaydi', async () => {
      const audioOff = {
        ...book,
        editions: [{ format: BookFormat.EBOOK }, { format: BookFormat.AUDIO, isActive: false }],
      } as unknown as Book;
      const { service } = build([PurchaseFormat.EBOOK], audioOff);

      await expect(
        service.create('u1', { bookId: 'b1', format: PurchaseFormat.AUDIO }),
      ).rejects.toThrow('purchase.format_not_sold');
      // Faol format bittasi — u allaqachon bor.
      await expect(
        service.create('u1', { bookId: 'b1', format: PurchaseFormat.BOTH }),
      ).rejects.toThrow('purchase.already_owned');
    });

    it('kirish: elektron xarid egasi audioga kira olmaydi', async () => {
      const { service } = build([PurchaseFormat.EBOOK]);

      await expect(service.hasPaid('u1', 'b1', BookFormat.EBOOK)).resolves.toBe(true);
      await expect(service.hasPaid('u1', 'b1', BookFormat.AUDIO)).resolves.toBe(false);
    });
  });
});
