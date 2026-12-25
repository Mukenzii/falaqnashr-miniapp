import { MigrationInterface, QueryRunner } from 'typeorm';
import { REASON_CODES } from '@modules/gamification/anti-cheat-flags';

/**
 * Faqat **sabab** bayrog'i tufayli ochilgan operator ishlarini yopadi
 * (`moderation.md` §3.7).
 *
 * 2026-11-17 ga qadar har qanday bayroq sessiyani navbatga qo'yardi
 * (`review_status = 'OPEN'`), shu bilan birga bayroqlarning katta
 * qismi "vaqt nega kamaydi" degan hisob sababi: kitob fonda qolgan,
 * oraliq boshqa qurilmada allaqachon sanalgan va shunga o'xshash
 * **normal** hodisalar. Natijada navbat shovqinga to'lib, operator
 * uchun ishlatib bo'lmaydigan holga kelgan: prodda tekshirilganda
 * 51 ta `OPEN` ishning birortasida ham haqiqiy signal yo'q edi.
 *
 * Shu sababli eski qatorlar yangi qoida bo'yicha qayta baholanadi.
 * Tegiladigan qatorlar **faqat** `OPEN`: operator allaqachon qaror
 * qilgan (`DISMISSED` / `CONFIRMED`) ishlar o'z holida qoladi va
 * `reviewed_at` / `reviewed_by` ham tegilmaydi.
 *
 * Shart "hamma bayroq ma'lum sabab emasmi" shaklida: noma'lum kod
 * signal deb qaraladi (`REASON_CODES` izohi), ya'ni tanimagan
 * bayroqli ish jimgina yopilib ketmaydi.
 */
export class CloseReasonOnlyCases1799000000000 implements MigrationInterface {
  name = 'CloseReasonOnlyCases1799000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const reasons = [[...REASON_CODES]];

    // Avval sanaymiz, keyin yangilaymiz. `UPDATE ... RETURNING` ning
    // natija shakli TypeORM drayverida boshqacha (`[qatorlar, soni]`),
    // ya'ni `result.length` har doim `2` chiqib, jurnalga yolg'on
    // raqam yozilardi — stagingda aynan shunday bo'ldi: 10 ta qator
    // yangilandi, log esa "2 ta" dedi.
    const [{ count }]: { count: number }[] = await queryRunner.query(
      `SELECT count(*)::int AS count
         FROM activity_sessions
        WHERE review_status = 'OPEN' AND flags <@ $1::text[]`,
      reasons,
    );

    await queryRunner.query(
      `UPDATE activity_sessions
          SET review_status = NULL, updated_at = now()
        WHERE review_status = 'OPEN'
          AND flags <@ $1::text[]`,
      reasons,
    );
    console.log(`Sababdan iborat ${count} ta operator ishi yopildi.`);
  }

  /**
   * Orqaga qaytarish eski qoidani tiklaydi: bayrog'i bor, lekin
   * ishi yo'q sessiyalar yana `OPEN` bo'ladi. Aniq o'sha qatorlar
   * emas (kaytarilgan to'plam keyin qo'shilganlarni ham qamraydi),
   * lekin natija eski xulq bilan **bir xil** — ilgari bayroqli
   * sessiya hech qachon `review_status = NULL` holatida qolmasdi.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE activity_sessions
          SET review_status = 'OPEN', updated_at = now()
        WHERE review_status IS NULL
          AND array_length(flags, 1) > 0`,
    );
  }
}
