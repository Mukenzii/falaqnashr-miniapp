import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Eski `autoRenew = true` bayroqlarini tozalaydi.
 *
 * Avtomatik yangilash 2026-11-05 da paydo bo'ldi va u **opt-in**:
 * foydalanuvchi `PATCH /subscriptions/me/auto-renew` bilan o'zi
 * yoqadi. Shunga qaramay bazada bayroq yoqilgan qatorlar bor —
 * ularni eski mock `confirm()` qo'yib ketgan (u `autoRenew = true`
 * yozardi; prodda 1 qator, stagingda 3).
 *
 * Nega tozalash kerak: kunlik skaner shu qatorlarni **kartasiz
 * avtomatik obuna** deb ko'radi va egasiga "obuna yangilanmadi,
 * avtomatik yangilash o'chirildi" xabarini yuboradi. Odam esa
 * hech qachon hech narsa yoqmagan — xabar yolg'on bo'lardi.
 *
 * Guard `renewCardId IS NULL`: haqiqiy opt-in'da karta **majburiy**
 * (`setAutoRenew` kartasiz yoqmaydi, `prepareRenewal` esa kartani
 * yangi qatorga ko'chiradi), ya'ni bu shart aynan eski yozuvlarni
 * ajratadi va rostdan yoqilgan obunaga tegmaydi.
 *
 * `down()` **bo'sh**: qaysi qatorda bayroq bo'lganini qayta tiklash
 * mumkin emas va kerak ham emas — hech kim uni ataylab yoqmagan.
 */
export class ClearLegacyAutoRenew1798200000000 implements MigrationInterface {
  name = 'ClearLegacyAutoRenew1798200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const result = await queryRunner.query(
      `UPDATE user_subscriptions
          SET "autoRenew" = false, "renewAttempts" = 0
        WHERE "autoRenew" = true
          AND "renewCardId" IS NULL`,
    );
    const cleared = Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 0;
    if (cleared > 0) {
      console.log(`ClearLegacyAutoRenew: ${cleared} qatorda eski bayroq tozalandi`);
    }
  }

  public async down(): Promise<void> {
    // Ataylab bo'sh — yuqoridagi izohga qarang.
  }
}
