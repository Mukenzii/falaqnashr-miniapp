import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `books.slug` unikal indeksini **partial** qiladi: `WHERE slug IS NOT NULL
 * AND deleted_at IS NULL`.
 *
 * Muammo: slug generatsiyasi (`BooksService.generateSlug`) TypeORM orqali
 * tekshiradi va soft-delete qilingan kitoblarni **ko'rmaydi**, eski indeks esa
 * ularni **qamrab olardi**. Natijada o'chirilgan kitob nomini qayta ishlatganda
 * kod "slug bo'sh" deb INSERT qilardi, Postgres esa 23505 bilan rad etardi →
 * foydalanuvchiga `409 Conflict`.
 *
 * Loyihada bu naqsh allaqachon qo'llanilgan: `users.phone`, `users.email`,
 * `users.googleId`, `users.appleId`, `book_editions`, `encrypted_assets`.
 *
 * Ma'lumotga tegmaydi — faqat indeks almashtiriladi.
 */
export class BooksSlugPartialUnique1791800000000 implements MigrationInterface {
  name = 'BooksSlugPartialUnique1791800000000';

  /** TypeORM avtomat bergan nom (jadval+ustun hashidan — barcha muhitlarda bir xil). */
  private static readonly INDEX = 'IDX_4dc5a40933419641440fbd95e8';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "${BooksSlugPartialUnique1791800000000.INDEX}"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "${BooksSlugPartialUnique1791800000000.INDEX}" ON "books" ("slug")
       WHERE "slug" IS NOT NULL AND "deleted_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "${BooksSlugPartialUnique1791800000000.INDEX}"`);
    // Diqqat: qaytarishdan oldin o'chirilgan kitoblar bilan slug to'qnashuvi
    // bo'lmasligi kerak, aks holda indeks yaratilmaydi.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "${BooksSlugPartialUnique1791800000000.INDEX}" ON "books" ("slug")`,
    );
  }
}
