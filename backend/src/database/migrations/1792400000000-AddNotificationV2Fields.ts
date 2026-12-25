import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bildirishnomalarning v2 maydonlari (BACKEND_API.md §3.25).
 *
 * Uchta yangi tur (`ACHIEVEMENT`, `SUBSCRIPTION_EXPIRY`, `SYSTEM`) mavjud
 * enumga qo'shiladi, va ko'rsatish uchun yangi ustunlar — hammasi
 * nullable, ya'ni mavjud bildirishnomalar o'zgarmaydi.
 *
 * `ALTER TYPE ... ADD VALUE` ni tranzaksiya ichida bajarib bo'lmaydi
 * (PG 11 gacha), shuning uchun `IF NOT EXISTS` bilan va alohida
 * so'rovlar sifatida yuboriladi.
 */
export class AddNotificationV2Fields1792400000000 implements MigrationInterface {
  name = 'AddNotificationV2Fields1792400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const value of ['ACHIEVEMENT', 'SUBSCRIPTION_EXPIRY', 'SYSTEM']) {
      await queryRunner.query(
        `ALTER TYPE "public"."notifications_type_enum" ADD VALUE IF NOT EXISTS '${value}'`,
      );
    }

    await queryRunner.query(
      `CREATE TYPE "public"."notifications_subtype_enum" AS ENUM('NEW_AUDIO_EDITION', 'AUTHOR_NEW_RELEASE', 'BOOK_REQUEST_FULFILLED')`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD "subtype" "public"."notifications_subtype_enum"`,
    );
    await queryRunner.query(`ALTER TABLE "notifications" ADD "eyebrow" character varying(100)`);
    await queryRunner.query(`ALTER TABLE "notifications" ADD "imageUrl" character varying`);
    await queryRunner.query(`ALTER TABLE "notifications" ADD "meta" jsonb`);
    await queryRunner.query(`ALTER TABLE "notifications" ADD "actions" jsonb`);
    await queryRunner.query(`ALTER TABLE "notifications" ADD "deepLink" character varying`);
    await queryRunner.query(`ALTER TABLE "notifications" ADD "sender" character varying(100)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Yangi turdagi qatorlar **avval** o'chiriladi. PostgreSQL enum
    // qiymatini olib tashlay olmaydi, lekin oldingi migratsiyaning
    // `down()` i turni noldan qayta yaratadi
    // (`1790000000000-AddReviewAdminReply.ts`) va `USING ...::enum` cast
    // "invalid input value" bilan yiqilardi — ya'ni ikki qadam orqaga
    // qaytarish o'rtasida to'xtab qolardi. O'sha migratsiya ham
    // `REVIEW_REPLY` uchun aynan shunday qilgan.
    await queryRunner.query(
      `DELETE FROM "notifications" WHERE "type" IN ('ACHIEVEMENT', 'SUBSCRIPTION_EXPIRY', 'SYSTEM')`,
    );
    // Sozlamalardagi havolalar ham tozalanadi (`disabledTypes` — jsonb).
    await queryRunner.query(
      `UPDATE "notification_preferences"
       SET "disabledTypes" = "disabledTypes" - 'ACHIEVEMENT' - 'SUBSCRIPTION_EXPIRY'`,
    );

    for (const column of ['sender', 'deepLink', 'actions', 'meta', 'imageUrl', 'eyebrow']) {
      await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN "${column}"`);
    }
    await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN "subtype"`);
    await queryRunner.query(`DROP TYPE "public"."notifications_subtype_enum"`);
    // Enum qiymatlarining o'zi qoladi — PostgreSQL ularni olib tashlay
    // olmaydi. Yuqorida ulardan foydalanayotgan qatorlar o'chirilgani
    // uchun bu keyingi revertlarga xalal bermaydi.
  }
}
