import { BookFormat } from './book-format.enum';
import { PurchaseFormat } from './purchase-format.enum';

/** Narx uchun kerakli kitob maydonlari (entity yoki qisman yuklangan qator). */
export interface PricedBook {
  /** Ikkala format (`BOTH`) narxi — v1 ilovalar ko'radigan yagona narx. */
  readonly price: number | null;
  readonly ebookPrice?: number | null;
  readonly audioPrice?: number | null;
  /** Kitobdagi formatlar; berilmasa format mavjudligi tekshirilmaydi. */
  readonly editions?: ReadonlyArray<{ readonly format: BookFormat; readonly isActive?: boolean }>;
}

/**
 * Sotuvdagi formatlar: faqat **faol** nashrlar. Admin nashrni
 * o'chirib qo'ysa (katalogda ko'rinmaydi), uni sotish ham to'xtaydi.
 */
export function activeFormats(book: PricedBook): BookFormat[] {
  return (book.editions ?? [])
    .filter((edition) => edition.isActive !== false)
    .map((edition) => edition.format);
}

/**
 * Format bo'yicha narx (B5) — **yagona manba**: xarid ham, promokod
 * ham shu yerdan oladi, aks holda chegirma boshqa narxdan hisoblanardi.
 *
 * `null` — bu qamrov alohida sotilmaydi:
 * - `EBOOK`/`AUDIO` narxi qo'yilmagan (faqat "ikkalasi" sotiladi);
 * - kitobda o'sha format yo'q (audio narxi bor-u, audio nashri yo'q).
 */
export function priceForFormat(book: PricedBook, format: PurchaseFormat): number | null {
  if (format === PurchaseFormat.BOTH) return book.price ?? null;

  const editionFormat = format === PurchaseFormat.EBOOK ? BookFormat.EBOOK : BookFormat.AUDIO;
  if (book.editions && !activeFormats(book).includes(editionFormat)) {
    return null;
  }
  const price = format === PurchaseFormat.EBOOK ? book.ebookPrice : book.audioPrice;
  return price ?? null;
}

/**
 * Xarid so'ralgan formatni ochadimi.
 *
 * `null` — eski xarid (format yozilmagan): ikkalasini ochadi.
 * `format` berilmasa (umumiy "egasimi?" tekshiruvi) — har qanday
 * to'langan xarid yetarli.
 */
export function purchaseCovers(
  purchased: PurchaseFormat | null,
  format: BookFormat | undefined,
): boolean {
  if (purchased === null || purchased === PurchaseFormat.BOTH || format === undefined) return true;
  return (purchased as string) === (format as string);
}
