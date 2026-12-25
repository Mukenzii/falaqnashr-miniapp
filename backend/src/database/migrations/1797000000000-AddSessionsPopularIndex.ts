import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `/books/popular` agregati uchun indeks (BACKEND_API.md §3.21,
 * mobil feedback §5).
 *
 * Endpoint ommaviy va `activity_sessions` bo'yicha
 * `GROUP BY book_id` + `SUM(accepted_seconds)` qiladi. Jadvalda
 * mos indeks yo'q edi — mavjudlari `(user_id, …)` va
 * `(review_status, started_at)` bo'yicha, ya'ni so'rov butun
 * jadvalni skanerlardi. Jadval esa har o'qish sessiyasida o'sadi,
 * ya'ni sxemadagi eng tez o'sadiganlardan biri.
 *
 * `CONCURRENTLY` **ishlatilmaydi**: TypeORM migratsiyalarni
 * tranzaksiyada bajaradi, `CREATE INDEX CONCURRENTLY` esa
 * tranzaksiya ichida ishlamaydi. Jadval hozir kichik, keyinchalik
 * kattalashsa indeks qo'lda, tranzaksiyadan tashqarida quriladi.
 */
export class AddSessionsPopularIndex1797000000000 implements MigrationInterface {
  name = 'AddSessionsPopularIndex1797000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sessions_popular"
         ON "activity_sessions" ("started_at", "book_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_sessions_popular"`);
  }
}
