import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `books.avgRating` / `books.reviewCount` ni **amaldagi** moderatsiya
 * rejimiga qarab qayta hisoblaydi.
 *
 * Oldingi migratsiya (`ReviewModerationBackToPost1798700000000`) buni
 * faqat rejimni **o'zi** o'zgartirgan bazada qiladi. Prodda esa rejim
 * qo'lda (SQL bilan) `POST` ga qaytarilgan, ya'ni o'sha migratsiya
 * qatorni o'zgargan deb topmaydi va qayta hisoblashni o'tkazib
 * yuboradi — ko'rsatkichlar `PRE` davrida hisoblangan holda qoladi.
 *
 * Shu sababli bu migratsiya **shartsiz** ishlaydi, lekin rejimni
 * sozlamadan o'qiydi: `PRE` da turgan muhitda `PENDING` sharhlar
 * sanalmaydi. Ikkala holatda ham natija `ReviewsService.recalculate`
 * bergan qiymat bilan bir xil, ya'ni takroran ishga tushirish
 * xavfsiz.
 *
 * `down()` yo'q: qayta hisoblangan qiymat — to'g'ri qiymat, uni
 * "orqaga qaytarish" ma'nosiz.
 */
export class RecalculateReviewCounters1798800000000 implements MigrationInterface {
  name = 'RecalculateReviewCounters1798800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const [row] = await queryRunner.query(
      `SELECT upper(btrim(value->>'moderationMode')) AS mode
         FROM settings
        WHERE key = 'reviewModeration' AND jsonb_typeof(value) = 'object'`,
    );
    // Sozlama yo'q bo'lsa koddagi standart — `POST`.
    const statuses = row?.mode === 'PRE' ? ['APPROVED'] : ['PENDING', 'APPROVED'];

    await queryRunner.query(
      `UPDATE books b
          SET "avgRating" = COALESCE(agg.avg, 0),
              "reviewCount" = COALESCE(agg.cnt, 0)
         FROM (
           SELECT r."bookId",
                  ROUND(AVG(r.rating)::numeric, 2) AS avg,
                  COUNT(*)::int AS cnt
             FROM reviews r
            WHERE r.deleted_at IS NULL
              AND r.status = ANY($1::varchar[])
            GROUP BY r."bookId"
         ) agg
        WHERE b.id = agg."bookId"
          AND (b."avgRating" IS DISTINCT FROM COALESCE(agg.avg, 0)
            OR b."reviewCount" IS DISTINCT FROM COALESCE(agg.cnt, 0))`,
      [statuses],
    );
    // Ko'rinadigan sharhi qolmagan kitob yuqoridagi `JOIN` ga
    // tushmaydi — uni alohida nolga tushiramiz.
    await queryRunner.query(
      `UPDATE books b
          SET "avgRating" = 0, "reviewCount" = 0
        WHERE (b."reviewCount" <> 0 OR b."avgRating" <> 0)
          AND NOT EXISTS (
            SELECT 1 FROM reviews r
             WHERE r."bookId" = b.id
               AND r.deleted_at IS NULL
               AND r.status = ANY($1::varchar[])
          )`,
      [statuses],
    );
  }

  public async down(): Promise<void> {
    // Ataylab bo'sh — yuqoridagi izohga qarang.
  }
}
