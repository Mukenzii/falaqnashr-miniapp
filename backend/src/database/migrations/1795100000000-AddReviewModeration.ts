import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sharh moderatsiyasi (`moderation.md` §4).
 *
 * Mavjud sharhlar **`APPROVED`** bo'ladi (qaror 8: backfill yo'q).
 * Yangi sharh esa `PENDING` — ustun standarti shuning uchun
 * `PENDING`, eski qatorlar bir martalik `UPDATE` bilan
 * tasdiqlanadi. Teskarisi qilinsa (standart `APPROVED`),
 * `PRE` rejimiga o'tgan nashriyotda hamma yangi sharh
 * tekshiruvsiz chiqib ketardi.
 *
 * `APPROVED` qilingan eski sharhlar uchun +15 yong'oq
 * **berilmaydi**: ular moderatsiyadan o'tmagan, shunchaki
 * mavjud edi.
 */
export class AddReviewModeration1795100000000 implements MigrationInterface {
  name = 'AddReviewModeration1795100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "reviews"
        ADD "status" character varying(16) NOT NULL DEFAULT 'PENDING',
        ADD "moderation_reason" text,
        ADD "moderated_at" TIMESTAMP WITH TIME ZONE,
        ADD "moderated_by_id" uuid,
        ADD "auto_flags" text array NOT NULL DEFAULT '{}'
    `);

    await queryRunner.query(`UPDATE "reviews" SET "status" = 'APPROVED'`);

    await queryRunner.query(`
      ALTER TABLE "reviews"
        ADD CONSTRAINT "FK_reviews_moderated_by" FOREIGN KEY ("moderated_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL
    `);

    await queryRunner.query(
      `CREATE INDEX "IDX_reviews_status_created" ON "reviews" ("status", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_reviews_book_status" ON "reviews" ("bookId", "status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_reviews_book_status"`);
    await queryRunner.query(`DROP INDEX "IDX_reviews_status_created"`);
    await queryRunner.query(`ALTER TABLE "reviews" DROP CONSTRAINT "FK_reviews_moderated_by"`);
    await queryRunner.query(`
      ALTER TABLE "reviews"
        DROP COLUMN "auto_flags",
        DROP COLUMN "moderated_by_id",
        DROP COLUMN "moderated_at",
        DROP COLUMN "moderation_reason",
        DROP COLUMN "status"
    `);
  }
}
