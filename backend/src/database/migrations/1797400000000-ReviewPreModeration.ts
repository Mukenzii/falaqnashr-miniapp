import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sharh moderatsiyasini **oldindan** rejimiga o'tkazadi
 * (mahsulot qarori, 2026-11-05; mobil feedback §2.2).
 *
 * Ilgari `POST` edi: `PENDING` sharh mehmonlarga ham ko'rinar,
 * `reviewCount`/`avgRating` ga darhol qo'shilar va +15 yong'oq
 * ham darhol berilardi — ya'ni moderatsiyaning ma'nosi qolmasdi.
 * `PRE` da tasdiqlanmagan sharh **faqat muallifning o'ziga**
 * ko'rinadi (`listForBook` o'z sharhini alohida qaytaradi),
 * ko'rsatkichlar va yong'oq esa tasdiqlangandan keyin.
 *
 * Guard **aynan `POST`** ni talab qiladi: admin boshqa qiymat
 * qo'ygan muhitga tegilmaydi. `autoModeration` tegilmaydi.
 *
 * `configVersion` oshirilmaydi: `reviewModeration` faqat-server
 * kaliti (taqiqlangan so'zlar ro'yxati ilovaga chiqmaydi), ya'ni
 * mobil ko'radigan konfig o'zgarmaydi.
 *
 * **Diqqat:** o'tishdan keyin bazadagi `PENDING` sharhlar ommaviy
 * javobdan chiqadi. Bu ataylab — admin ularni ko'rib chiqadi.
 *
 * Shu sababli `books.avgRating`/`reviewCount` ham **qayta
 * hisoblanadi**: ular denormallashtirilgan ustunlar va faqat yangi
 * sharh yozilganda yangilanadi (`ReviewsService.recalculate`, kitob
 * bo'yicha, dangasa). Tegilmasa, bitta `APPROVED` 5★ va bitta
 * `PENDING` 1★ bo'lgan kitob katalogda `3.0 / 2 sharh` bo'lib
 * turar, sharhlar ekranida esa `5.0 / 1` ko'rinardi — va kimdir
 * o'sha kitobga yangi sharh yozmaguncha **abadiy** shunday
 * qolardi.
 *
 * **Prodda mavjud sharhlar yo'qolmaydi.** `1795100000000`
 * (`AddReviewModeration`) `status` ustunini qo'shganda eski
 * sharhlarning hammasini `APPROVED` qiladi (qaror 8, +15 yong'oq
 * berilmaydi), ya'ni prodga chiqqanda 398 ta sharh ham, 19 ta
 * kitobning reytingi ham joyida qoladi. Qayta hisob faqat delta
 * arifmetikasidan qolgan nomuvofiqlikni to'g'rilaydi.
 *
 * Stagingda esa tasdiqlanmagan sharhlar bor (v2 dan keyin
 * yozilgan) — ularning reytingi 0 ga tushadi. Bu **to'g'ri**:
 * admin ularni tasdiqlasa, reyting qaytadi.
 */
export class ReviewPreModeration1797400000000 implements MigrationInterface {
  name = 'ReviewPreModeration1797400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await setMode(queryRunner, 'POST', 'PRE');
    await recalculateBookRatings(queryRunner, ['APPROVED']);
  }

  /**
   * **Ataylab hech narsa qilmaydi.**
   *
   * Teskari yurish `PRE` turgan hamma muhitni `POST` ga
   * o'tkazardi — admin panelidan `PRE` ni **o'zi** tanlagan
   * muhitni ham. Oddiy `migration:revert` esa o'sha muhitda
   * tasdiqlanmagan hamma sharhni jimgina chiqarib yuborardi va
   * keyingi qayta hisobda ularni reytingga qo'shardi. Buni
   * orqaga qaytarib bo'lmaydi.
   *
   * Rejimni qaytarish kerak bo'lsa — admin panelidan
   * (`moderationMode: POST`), o'sha yerda reyting ham qayta
   * hisoblanadi.
   */
  public async down(): Promise<void> {
    // Hech narsa.
  }
}

/**
 * `books.avgRating`/`reviewCount` ni ko'rinadigan sharhlardan
 * qayta hisoblaydi.
 *
 * SQL `ReviewsService.recalculate` bilan bir xil, farqi —
 * **hamma kitob** bo'yicha bir marta.
 */
async function recalculateBookRatings(queryRunner: QueryRunner, statuses: string[]): Promise<void> {
  await queryRunner.query(
    `UPDATE books b
        SET "avgRating" = COALESCE(agg.avg, 0),
            "reviewCount" = COALESCE(agg.cnt, 0)
       FROM (
         SELECT b2.id AS book_id,
                ROUND(AVG(r.rating)::numeric, 2) AS avg,
                COUNT(r.id)::int AS cnt
           FROM books b2
           LEFT JOIN reviews r
                  ON r."bookId" = b2.id
                 AND r.deleted_at IS NULL
                 AND r.status = ANY($1::varchar[])
          GROUP BY b2.id
       ) agg
      WHERE b.id = agg.book_id
        AND (b."avgRating" <> COALESCE(agg.avg, 0)
             OR b."reviewCount" <> COALESCE(agg.cnt, 0))`,
    [statuses],
  );
}

/** `moderationMode` ni almashtiradi — faqat aynan `from` turganda. */
async function setMode(queryRunner: QueryRunner, from: string, to: string): Promise<void> {
  await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{moderationMode}', $2::jsonb)
      WHERE key = 'reviewModeration'
        AND value->>'moderationMode' = $1`,
    [from, JSON.stringify(to)],
  );
}
