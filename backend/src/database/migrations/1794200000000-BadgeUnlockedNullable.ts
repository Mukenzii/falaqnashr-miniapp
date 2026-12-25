import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `user_badges.unlocked_at` — endi `NULL` bo'lishi mumkin.
 *
 * Operator nishonni olib qo'yganda qator **o'chirilmaydi**,
 * `unlocked_at` nolga tushadi (moderation.md §2.7). O'chirilsa
 * nishon qoida bo'yicha qayta ochilar, yong'oq idempotentlik
 * kaliti esa allaqachon band bo'lgani uchun `reward_acorns`
 * nolga yozilib, foydalanuvchi aslida olgan mukofot kartada
 * "+0" bo'lib ko'rinardi.
 */
export class BadgeUnlockedNullable1794200000000 implements MigrationInterface {
  name = 'BadgeUnlockedNullable1794200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user_badges" ALTER COLUMN "unlocked_at" DROP NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "user_badges" SET "unlocked_at" = now() WHERE "unlocked_at" IS NULL`,
    );
    await queryRunner.query(`ALTER TABLE "user_badges" ALTER COLUMN "unlocked_at" SET NOT NULL`);
  }
}
