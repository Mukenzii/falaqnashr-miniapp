import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `bookmarks` ga v2 maydonlari (BACKEND_API.md §3.27).
 *
 * - `chapterIndex` — AUDIO bob raqami (0 dan). Usiz ilova boshqa bob
 *   xatcho'pini joriy bob ichida `seek` qilib, noto'g'ri joyga sakraydi;
 * - `percent` — EBOOK uchun qurilmadan mustaqil joy (o'nlik son);
 * - `locator` — aniq sakrash uchun `{ blockStart, offStart }`.
 *
 * Uchalasi ham `NULL` bo'la oladi: mavjud xatcho'plar o'zgarmaydi va eski
 * ilova bu maydonlarni yubormaydi.
 */
export class AddBookmarkV2Fields1792300000000 implements MigrationInterface {
  name = 'AddBookmarkV2Fields1792300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "bookmarks" ADD "chapterIndex" integer`);
    await queryRunner.query(`ALTER TABLE "bookmarks" ADD "percent" numeric(5,2)`);
    await queryRunner.query(`ALTER TABLE "bookmarks" ADD "locator" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "bookmarks" DROP COLUMN "locator"`);
    await queryRunner.query(`ALTER TABLE "bookmarks" DROP COLUMN "percent"`);
    await queryRunner.query(`ALTER TABLE "bookmarks" DROP COLUMN "chapterIndex"`);
  }
}
