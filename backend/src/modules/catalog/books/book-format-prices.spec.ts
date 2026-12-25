import { BadRequestException } from '@nestjs/common';
import { BooksService } from './books.service';
import { Book } from './book.entity';
import { BookAccessType } from './book-access-type.enum';
import { BookFormat } from './book-format.enum';

/**
 * B5: ikki formatli kitobda alohida narxlar birga qo'yiladi — aks holda
 * bitta formatni olgan odam ikkinchisini hech qanday yo'l bilan ola olmasdi.
 */
describe('BooksService — format narxlari to‘liqligi', () => {
  const assertComplete = (book: Partial<Book>) =>
    (
      Object.create(BooksService.prototype) as { assertFormatPricesComplete(b: Book): void }
    ).assertFormatPricesComplete(book as Book);

  const twoFormats = {
    accessType: BookAccessType.PURCHASE,
    editions: [{ format: BookFormat.EBOOK }, { format: BookFormat.AUDIO }],
  } as unknown as Partial<Book>;

  it('bittasi qo‘yilsa — 400', () => {
    expect(() => assertComplete({ ...twoFormats, ebookPrice: 12_000, audioPrice: null })).toThrow(
      BadRequestException,
    );
  });

  it('ikkalasi birga yoki ikkalasi bo‘sh — joyida', () => {
    expect(() =>
      assertComplete({ ...twoFormats, ebookPrice: 12_000, audioPrice: 16_000 }),
    ).not.toThrow();
    expect(() =>
      assertComplete({ ...twoFormats, ebookPrice: null, audioPrice: null }),
    ).not.toThrow();
  });

  it('bitta (faol) formatli kitobda cheklov yo‘q', () => {
    expect(() =>
      assertComplete({
        accessType: BookAccessType.PURCHASE,
        editions: [{ format: BookFormat.EBOOK }, { format: BookFormat.AUDIO, isActive: false }],
        ebookPrice: 12_000,
        audioPrice: null,
      } as unknown as Partial<Book>),
    ).not.toThrow();
  });
});
