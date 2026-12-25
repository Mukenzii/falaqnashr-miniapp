import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `reviewModeration.moderationMode` ni `POST` ga qaytaradi va kitob
 * ko'rsatkichlarini qayta hisoblaydi.
 *
 * **Nega.** Spetsifikatsiyada (`moderation.md` §7.3) va prodda rejim
 * `POST` edi. 2026-11-05 da standart `PRE` ga o'zgartirilib,
 * hujjatga "mahsulot egasi qarori" deb yozilgan edi — bunday qaror
 * bo'lmagan. 2026-11-13 da mahsulot egasi `POST` ni tasdiqladi.
 *
 * Koddagi standartni qaytarishning **o'zi yetmaydi**:
 * `seed:settings` `ON CONFLICT DO NOTHING` bilan ishlaydi, ya'ni
 * oradagi davrda urug'langan muhitlarda bazada `PRE` saqlanib
 * qolgan va `SettingsService.get` har doim o'shani o'qiydi.
 *
 * **Ko'rsatkichlar ham.** `books.avgRating` va `books.reviewCount` —
 * denormal ustunlar; ular faqat sharh yozilganda yoki moderatsiya
 * qilinganda qayta hisoblanadi (`ReviewsService.recalculate`) va
 * ko'rinadigan holatlar ro'yxatiga bog'liq. Rejim almashganda
 * backfill bo'lmasa, katalog kartasi bir sonni, kitob sahifasidagi
 * `/reviews/summary` (u har safar jonli hisoblaydi) boshqa sonni
 * ko'rsatib turardi — va bu holat o'sha kitobga yangi sharh
 * kelmaguncha qolib ketardi.
 *
 * Faqat **rejim rostdan o'zgargan** bazada ishlaydi; `POST` da
 * turgan muhitda ikkala qadam ham no-op (idempotent).
 */
export class ReviewModerationBackToPost1798700000000 implements MigrationInterface {
  name = 'ReviewModerationBackToPost1798700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const result = await queryRunner.query(
      `UPDATE settings
          SET value = jsonb_set(value, '{moderationMode}', '"POST"'::jsonb, true)
        WHERE key = 'reviewModeration'
          AND jsonb_typeof(value) = 'object'
          AND COALESCE(upper(btrim(value->>'moderationMode')), '') <> 'POST'`,
    );
    if (affected(result) === 0) {
      return;
    }
    await recalculateVisible(queryRunner, ['PENDING', 'APPROVED']);
  }

  /**
   * `down()` rejimni `PRE` ga qaytaradi — migratsiya aynan shu
   * o'zgarishni olib keldi. Ko'rsatkichlar ham o'sha rejimga mos
   * qayta hisoblanadi, aks holda orqaga qaytarilgan bazada
   * katalog `PENDING` sharhlarni sanab turardi.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    const result = await queryRunner.query(
      `UPDATE settings
          SET value = jsonb_set(value, '{moderationMode}', '"PRE"'::jsonb, true)
        WHERE key = 'reviewModeration'
          AND jsonb_typeof(value) = 'object'
          AND COALESCE(upper(btrim(value->>'moderationMode')), '') = 'POST'`,
    );
    if (affected(result) === 0) {
      return;
    }
    await recalculateVisible(queryRunner, ['APPROVED']);
  }
}

/**
 * Sharhi bor har bir kitobning ko'rsatkichlarini berilgan holatlar
 * bo'yicha qayta hisoblaydi. Mantiq `ReviewsService.recalculate`
 * bilan bir xil, faqat bitta kitob emas — hammasi uchun.
 */
async function recalculateVisible(queryRunner: QueryRunner, statuses: string[]): Promise<void> {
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
      WHERE b.id = agg."bookId"`,
    [statuses],
  );
  // Ko'rinadigan sharhi **qolmagan** kitob yuqoridagi `JOIN` ga
  // tushmaydi, ya'ni eski qiymati bilan qolardi — uni alohida
  // nolga tushiramiz.
  await queryRunner.query(
    `UPDATE books b
        SET "avgRating" = 0, "reviewCount" = 0
      WHERE b."reviewCount" <> 0
        AND NOT EXISTS (
          SELECT 1 FROM reviews r
           WHERE r."bookId" = b.id
             AND r.deleted_at IS NULL
             AND r.status = ANY($1::varchar[])
        )`,
    [statuses],
  );
}

function affected(result: unknown): number {
  return Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 0;
}
