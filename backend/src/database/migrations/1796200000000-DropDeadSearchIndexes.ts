import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hech qanday so'rovga xizmat qilmaydigan ikki trigram indeksini
 * o'chiradi (foydalanuvchi qarori, 2026-10-29).
 *
 * `AddSearchIndexes1786230000000` to'rtta GIN indeksini
 * `CAST(ustun AS text)` ifodasida yaratgan. Jonli bazada
 * `EXPLAIN (enable_seqscan = off)` bilan tekshirildi:
 *
 * - `idx_categories_name_trgm`, `idx_collections_name_trgm` —
 *   **ishlatiladi**: `BaseService.searchPaginate` aynan
 *   `CAST(entity.name AS text) ILIKE` yozadi va ommaviy
 *   kategoriya/kolleksiya ro'yxatlari (`?search=`) shu yo'ldan
 *   o'tadi. Ular **qoladi**.
 * - `idx_books_title_trgm`, `idx_authors_name_trgm` — **o'lik**:
 *   kitob va muallif qidiruvi `search` modulidan o'tadi, u esa
 *   `lower(replace(concat_ws(' ', title->>'uz', …), …))` ni
 *   qidiradi — boshqa ifoda, shuning uchun seq scan majburlangan
 *   holatda ham indeks tanlanmaydi. `CAST(title AS text)`
 *   shaklini kod **ataylab** ishlatmaydi: unda jsonb
 *   **kalitlari** ham qidiruvga tushib, `search=uz` butun
 *   katalogni qaytarardi (`search-query.ts` izohi).
 *
 * Ya'ni bu ikkisi faqat `books`/`authors` ga yozishni
 * sekinlashtiradi (GIN indeks yangilanishi).
 *
 * `pg_trgm` kengaytmasi **qoladi**: qolgan ikki indeks unga
 * tayanadi va katalog o'sganda materiallashtirilgan
 * `search_text` ustuni uchun ham kerak bo'ladi.
 *
 * Baseline (`baseline-schema.ts`) kesim paytidagi holatni
 * ifodalaydi, shuning uchun unda to'rttasi ham qoladi: toza
 * bazada baseline to'rttasini yaratadi, keyin shu migratsiya
 * ikkitasini o'chiradi. Ortiqcha ish bir martalik.
 */
export class DropDeadSearchIndexes1796200000000 implements MigrationInterface {
  name = 'DropDeadSearchIndexes1796200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_books_title_trgm"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_authors_name_trgm"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "idx_books_title_trgm" ON "books" USING GIN (CAST("title" AS text) gin_trgm_ops)`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_authors_name_trgm" ON "authors" USING GIN (CAST("name" AS text) gin_trgm_ops)`,
    );
  }
}
