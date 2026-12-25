import { Injectable } from '@nestjs/common';
import { RedisService } from '@redis';

/** Kitob detali keshining amal qilish muddati (sekund). */
export const BOOK_DETAIL_CACHE_TTL = 300;

/**
 * Kitob detali keshini boshqaradi.
 *
 * Alohida servis, chunki keshni **ikki modul** bo'shatadi: kitobning
 * o'zi o'zgarganda (`BooksService`) va v2 meta'si yozilganda
 * (`BookV2MetaService`). Mantiq bir joyda turmasa, biri kalitni
 * yangilab, ikkinchisi eskisini o'chirishga urinib qolardi.
 */
@Injectable()
export class BookCacheService {
  constructor(private readonly redis: RedisService) {}

  key(identifier: string): string {
    return `cache:books:detail:${identifier}`;
  }

  /**
   * Kitob keshini tozalaydi. Kalit id va slug bo'yicha ikkita, chunki
   * `GET /books/:idOrSlug` ikkalasini ham qabul qiladi.
   *
   * Xato yutiladi: kesh tozalanmagani uchun asosiy amal (saqlash,
   * o'chirish) yiqilmasligi kerak.
   */
  async invalidate(book: { id: string; slug?: string | null }): Promise<void> {
    const keys = [this.key(book.id)];
    if (book.slug) {
      keys.push(this.key(book.slug));
    }
    await this.redis.del(...keys).catch(() => undefined);
    await this.invalidateCategoryCounts();
  }

  /**
   * Kategoriyalar ro'yxati keshini tozalaydi.
   *
   * Unda har kategoriyadagi nashr qilingan kitoblar soni bor
   * ("Diniy · 128 ta"): kitob chop etilsa yoki kategoriyasi
   * o'zgarsa, eskirgan **son** foydalanuvchiga ko'rinib turardi —
   * eskirgan tartibdan ko'ra sezilarliroq.
   */
  async invalidateCategoryCounts(): Promise<void> {
    // Kesh tozalanmagani asosiy amalni (saqlash, o'chirish)
    // to'xtatmasligi kerak.
    await this.redis.delByPattern('cache:categories:list:*').catch(() => 0);
  }
}
