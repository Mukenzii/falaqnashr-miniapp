import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sharhga admin javobi: `reviews` jadvaliga javob ustunlari + `notifications`
 * enum'iga `REVIEW_REPLY` turi.
 *
 * Eslatma: Postgres'da `ALTER TYPE ... ADD VALUE` qiymatni olib tashlashga
 * imkon bermaydi, shuning uchun `down` enum'ni qayta yaratadi.
 */
export class AddReviewAdminReply1790000000000 implements MigrationInterface {
  name = 'AddReviewAdminReply1790000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "reviews" ADD "adminReply" text`);
    await queryRunner.query(`ALTER TABLE "reviews" ADD "adminReplyAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "reviews" ADD "adminReplyById" uuid`);
    await queryRunner.query(
      `ALTER TABLE "reviews" ADD CONSTRAINT "FK_reviews_adminReplyById"
         FOREIGN KEY ("adminReplyById") REFERENCES "users"("id") ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `ALTER TYPE "notifications_type_enum" ADD VALUE IF NOT EXISTS 'REVIEW_REPLY'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "reviews" DROP CONSTRAINT "FK_reviews_adminReplyById"`);
    await queryRunner.query(`ALTER TABLE "reviews" DROP COLUMN "adminReplyById"`);
    await queryRunner.query(`ALTER TABLE "reviews" DROP COLUMN "adminReplyAt"`);
    await queryRunner.query(`ALTER TABLE "reviews" DROP COLUMN "adminReply"`);

    await queryRunner.query(`DELETE FROM "notifications" WHERE "type" = 'REVIEW_REPLY'`);
    await queryRunner.query(
      `UPDATE "notification_preferences"
         SET "disabledTypes" = "disabledTypes" - 'REVIEW_REPLY'`,
    );
    await queryRunner.query(
      `ALTER TYPE "notifications_type_enum" RENAME TO "notifications_type_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "notifications_type_enum" AS ENUM('NEW_BOOK', 'PROMO', 'REMINDER', 'LICENSE_EXPIRY')`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ALTER COLUMN "type" TYPE "notifications_type_enum"
         USING "type"::text::"notifications_type_enum"`,
    );
    await queryRunner.query(`DROP TYPE "notifications_type_enum_old"`);
  }
}
