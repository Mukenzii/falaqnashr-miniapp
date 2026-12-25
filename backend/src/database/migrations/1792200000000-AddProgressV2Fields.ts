import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `reading_progress` ga v2 maydonlari (BACKEND_API.md §3.18, §3.20).
 *
 * - `percent` smallint → numeric(5,2): ilova `round()` qilgani uchun 94.5
 *   95 ga aylanib, kitob "tugatildi" bo'lib qolardi;
 * - `chapterIndex`, `printPage` — bob va bosma sahifa;
 * - `clientUpdatedAt`, `deviceId` — oflayn yozuvlarni tartiblash uchun;
 * - `finishedAt` — bir marta qo'yiladi va tozalanmaydi.
 *
 * Mavjud qatorlar o'zgarmaydi: smallint → numeric kengaytirish, qiymatlar
 * saqlanadi; yangi ustunlar `NULL` oladi va eski ilova ularni yubormaydi.
 */
export class AddProgressV2Fields1792200000000 implements MigrationInterface {
  name = 'AddProgressV2Fields1792200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reading_progress" ALTER COLUMN "percent" TYPE numeric(5,2) USING "percent"::numeric(5,2)`,
    );
    await queryRunner.query(`ALTER TABLE "reading_progress" ADD "chapterIndex" integer`);
    await queryRunner.query(`ALTER TABLE "reading_progress" ADD "printPage" integer`);
    await queryRunner.query(
      `ALTER TABLE "reading_progress" ADD "clientUpdatedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`ALTER TABLE "reading_progress" ADD "deviceId" character varying`);
    await queryRunner.query(
      `ALTER TABLE "reading_progress" ADD "finishedAt" TIMESTAMP WITH TIME ZONE`,
    );

    // Migratsiyagacha chegaraga yetgan yozuvlar ham "tugatilgan" bo'lib
    // qolsin — aks holda qayta o'qiyotgan odam sharh huquqini yo'qotardi.
    // `updated_at` — tugatilgan aniq vaqt emas, lekin bizda boshqa manba yo'q.
    //
    // **AUDIO yozuvlari ehtiyotkorlik bilan.** Hozirgi ilova audio uchun
    // butun kitob emas, **bob** foizini yuboradi va `chapterIndex` ni
    // yubormaydi (§3.18). Ya'ni 12 bobli kitobning 1-bobidagi 96% bazada
    // `percent = 96` bo'lib turibdi. Uni to'g'ridan-to'g'ri to'ldirsak,
    // kitobning ~8% ini eshitgan odam abadiy "Tugatildi" bo'lib qolardi —
    // `finishedAt` esa hech qachon tozalanmaydi.
    //
    // Shuning uchun audio faqat **bitta bobli** kitoblarda to'ldiriladi:
    // u yerda bob foizi = kitob foizi.
    //
    // Chegara bu yerda 95 deb qotirilgan: migratsiya o'tmishdagi
    // yozuvlarni baholaydi, ular esa aynan shu qoida amal qilgan paytda
    // yozilgan. Keyinchalik adminkada chegara ko'tarilsa, bu qatorlarga
    // qayta baho berilmaydi.
    await queryRunner.query(`
      UPDATE "reading_progress" rp
      SET "finishedAt" = rp."updated_at"
      WHERE rp."percent" >= 95
        AND (
          rp."format" <> 'AUDIO'
          OR (
            SELECT count(*) FROM "encrypted_assets" a
            JOIN "book_editions" e ON e."id" = a."editionId"
            WHERE e."bookId" = rp."bookId"
              AND e."format" = 'AUDIO'
              AND a."kind" = 'CONTENT'
              AND a."deleted_at" IS NULL
              AND e."deleted_at" IS NULL
          ) = 1
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "reading_progress" DROP COLUMN "finishedAt"`);
    await queryRunner.query(`ALTER TABLE "reading_progress" DROP COLUMN "deviceId"`);
    await queryRunner.query(`ALTER TABLE "reading_progress" DROP COLUMN "clientUpdatedAt"`);
    await queryRunner.query(`ALTER TABLE "reading_progress" DROP COLUMN "printPage"`);
    await queryRunner.query(`ALTER TABLE "reading_progress" DROP COLUMN "chapterIndex"`);
    await queryRunner.query(
      `ALTER TABLE "reading_progress" ALTER COLUMN "percent" TYPE smallint USING round("percent")::smallint`,
    );
  }
}
