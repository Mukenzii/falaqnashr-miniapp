import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xatcho'pga idempotentlik kaliti (`clientId`) va uni qo'riqlaydigan
 * qisman unikal indeks (mobil feedback #13).
 *
 * Takrorlanishni **joy bo'yicha** aniqlab bo'lmaydi: AUDIO da
 * `position` — bob ichidagi sekund (1-bobning 120-soniyasi va
 * 5-bobning 120-soniyasi bir xil qiymat), EBOOK da esa qurilma
 * sahifasi — bir xil raqam turli qurilmalarda turli joyni
 * ko'rsatadi. Shuning uchun kalitni **ilova** beradi.
 *
 * Indeks `WHERE "clientId" IS NOT NULL AND deleted_at IS NULL`:
 * - kalit yubormaydigan eski ilovaga ta'sir qilmaydi (`NULL` lar
 *   indeksga kirmaydi, ya'ni ular avvalgidek takrorlanishi mumkin);
 * - soft-delete qilingan xatcho'p o'sha kalitni band qilib
 *   turmaydi — o'chirilgandan keyin qayta qo'yish mumkin.
 *
 * Indeks **mantiqning bir qismi**, shunchaki tezlashtirish emas:
 * `addBookmark` "o'qib-keyin-yozadi", ya'ni bir vaqtda kelgan
 * ikkita bir xil so'rov ikkalasi ham bo'sh natija ko'rib ikkita
 * qator yozardi. Unikal buzilishi servisda ushlanadi va mavjud
 * yozuv qaytariladi.
 */
export class AddBookmarkClientId1796500000000 implements MigrationInterface {
  name = 'AddBookmarkClientId1796500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "bookmarks" ADD COLUMN IF NOT EXISTS "clientId" character varying(64)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_bookmarks_user_client"
         ON "bookmarks" ("userId", "clientId")
       WHERE "clientId" IS NOT NULL AND "deleted_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_bookmarks_user_client"`);
    await queryRunner.query(`ALTER TABLE "bookmarks" DROP COLUMN IF EXISTS "clientId"`);
  }
}
