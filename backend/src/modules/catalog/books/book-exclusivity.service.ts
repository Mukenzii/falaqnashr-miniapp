import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BookAccessType } from './book-access-type.enum';
import { BookCacheService } from './book-cache.service';

/** Katalogning rejalashtirilgan ishlari navbati. */
export const CATALOG_QUEUE = 'catalog';
export const MOVE_TO_SUBSCRIPTION_JOB = 'move-exclusive-to-subscription';
/** Har soat boshida: kitob belgilangan soatdan ko'pi bilan bir soat kechikadi. */
export const MOVE_TO_SUBSCRIPTION_PATTERN = '0 * * * *';

/**
 * Eksklyuziv kitobni obunaga o'tkazish (B6, taqdimot 3.2).
 *
 * Yangi kitob avval faqat sotiladi, `subscriptionFrom` kelganda obuna
 * katalogiga qo'shiladi. `accessType` **bazada** almashtiriladi (hisoblab
 * chiqarilmaydi): katalog filtri, qidiruv, bosh sahifa bo'limlari va
 * ilova hammasi `accessType` ni o'qiydi — bitta joyda almashsa, hammasi
 * bir xil ko'radi.
 */
@Injectable()
export class BookExclusivityService {
  private readonly logger = new Logger(BookExclusivityService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly bookCache: BookCacheService,
  ) {}

  /**
   * Vaqti kelgan kitoblarni obunaga o'tkazadi. Idempotent: o'tganlar
   * `PURCHASE` emas, qayta tegilmaydi. Narxlar tozalanadi — obuna
   * kitobi alohida sotilmaydi (`books.service` qoidasi bilan bir xil).
   */
  async moveDueToSubscription(now: Date = new Date()): Promise<number> {
    // Postgres'da `UPDATE ... RETURNING` natijasi `[qatorlar, soni]` —
    // qatorlar birinchi elementda (`result.length` doim 2).
    const [rows] = (await this.dataSource.query(
      `UPDATE books
          SET "accessType" = $1, price = NULL, ebook_price = NULL, audio_price = NULL,
              updated_at = now()
        WHERE "accessType" = $2
          AND subscription_from IS NOT NULL
          AND subscription_from <= $3
          AND deleted_at IS NULL
        RETURNING id, slug`,
      [BookAccessType.SUBSCRIPTION, BookAccessType.PURCHASE, now],
    )) as [Array<{ id: string; slug: string | null }>, number];

    // Kitob sahifasi keshlanadi — aks holda TTL tugaguncha "sotib olish"
    // tugmasi ko'rinib turardi.
    for (const book of rows) {
      await this.bookCache.invalidate(book);
    }
    if (rows.length) {
      this.logger.log(
        `Obunaga o'tkazildi: ${rows.length} ta kitob (${rows.map((b) => b.id).join(', ')})`,
      );
    }
    return rows.length;
  }
}
