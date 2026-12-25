import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * v2 dan **oldin** tugatilgan kitoblarni band qiladi
 * (BACKEND_API.md §4.3/5, Q18).
 *
 * Launch paytida progressi allaqachon chegaradan yuqori bo'lgan
 * `ORDER BY` majburiy: bir kitobda EBOOK va AUDIO qatorlari
 * bo'lsa, `DISTINCT ON` tasodifiy birini tanlar va `day_key`
 * har ishga tushirishda boshqacha chiqardi.
 *
 * `day_key` **haqiqiy tugatilgan kundan** olinadi (03:00
 * chegarasi bilan), deploy kunidan emas: aks holda o'tgan
 * yillarda tugatilgan kitoblarning hammasi joriy yilga tushib,
 * yillik marafonni bir zarbada yakunlab qo'yardi.
 *
 * (foydalanuvchi, kitob) juftligi uchun `BOOK:{userId}:{bookId}`
 * kaliti 0 miqdorli yozuv bilan band qilinadi: ular v2 ga
 * o'tganda birinchi sessiyasidayoq "kitob tugatildi" mukofotini
 * olmasligi kerak — kitobni allaqachon tugatgan.
 *
 * Kod `ADMIN_ADJUSTMENT`: tizim kodi, reytingga hech qachon
 * kirmaydi va `BOOK_FINISHED` sanog'ini (yillik marafon) ham
 * buzmaydi. Miqdor 0, ya'ni balansga ta'siri yo'q.
 *
 * Shart — `finishedAt IS NOT NULL`, xom foiz emas. `finishedAt` ni
 * `LibraryService` o'z qoidalari bilan qo'yadi va audio nuansini
 * hisobga oladi (§3.18: tekshirilmagan `chapterIndex` da
 * "1-bobning 95% i butun kitob deb hisoblanib ketardi"). Xom foizga
 * tayanilsa, 12 bobli audiokitobning birinchi bobini 97% tinglagan
 * odamning kaliti band qilinib, u 50 yong'oqni hech qachon ololmay
 * qolardi.
 */
export class ClaimFinishedBooks1793600000000 implements MigrationInterface {
  name = 'ClaimFinishedBooks1793600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "acorn_ledger"
        ("user_id", "code", "amount", "idempotency_key", "day_key",
         "counts_for_leaderboard", "meta")
      SELECT DISTINCT ON (rp."userId", rp."bookId")
             rp."userId",
             'ADMIN_ADJUSTMENT',
             0,
             'BOOK:' || rp."userId" || ':' || rp."bookId",
             (((rp."finishedAt" AT TIME ZONE 'UTC') + interval '2 hours')::date),
             false,
             jsonb_build_object('reason', 'V2_MIGRATION', 'percent', rp."percent")
        FROM "reading_progress" rp
        JOIN "users" u ON u."id" = rp."userId"
       WHERE rp."finishedAt" IS NOT NULL
         AND rp."deleted_at" IS NULL
       ORDER BY rp."userId", rp."bookId", rp."finishedAt"
      ON CONFLICT ("idempotency_key") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "acorn_ledger"
        WHERE "code" = 'ADMIN_ADJUSTMENT' AND "meta"->>'reason' = 'V2_MIGRATION'`,
    );
  }
}
