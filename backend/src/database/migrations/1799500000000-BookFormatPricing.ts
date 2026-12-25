import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Format bo'yicha kitob narxi (B5, taqdimot 3.1) — 2026-12-12.
 *
 * - `books.ebook_price`, `books.audio_price` — bo'sh: hozircha hech bir
 *   format alohida sotilmaydi, ya'ni deploydan keyin xatti-harakat
 *   o'zgarmaydi. `books.price` "ikkalasi" narxi bo'lib qoladi.
 * - `purchases.format` — bo'sh: eski xaridlar ikkala formatni ochadi
 *   (qaror 2026-12-12), `BOTH` ga ko'chirish shart emas.
 */
export class BookFormatPricing1799500000000 implements MigrationInterface {
  name = 'BookFormatPricing1799500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "books" ADD COLUMN IF NOT EXISTS "ebook_price" integer`);
    await queryRunner.query(`ALTER TABLE "books" ADD COLUMN IF NOT EXISTS "audio_price" integer`);
    await queryRunner.query(
      `ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "format" character varying(8)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "purchases" DROP COLUMN IF EXISTS "format"`);
    await queryRunner.query(`ALTER TABLE "books" DROP COLUMN IF EXISTS "audio_price"`);
    await queryRunner.query(`ALTER TABLE "books" DROP COLUMN IF EXISTS "ebook_price"`);
  }
}
