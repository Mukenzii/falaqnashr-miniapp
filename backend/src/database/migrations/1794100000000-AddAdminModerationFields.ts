import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Operator vositalari uchun maydonlar (moderation.md §2.7, §2.8).
 *
 * `user_badges.source` — nishon qoida bo'yicha ochilganmi
 * (`RULE`) yoki admin qo'lda berganmi (`ADMIN`). Panel ikkisini
 * ajratib ko'rsatadi, chunki qo'lda berilganiga `rewardAcorns`
 * berilmaydi.
 *
 * Kuzatuv (`watch`) `user_gamification` ga qo'shiladi: har
 * foydalanuvchiga bitta qator allaqachon bor va kuzatuv —
 * o'sha holatning bir qismi. Foydalanuvchiga **ko'rinmaydi**
 * va hech narsani cheklamaydi.
 */
export class AddAdminModerationFields1794100000000 implements MigrationInterface {
  name = 'AddAdminModerationFields1794100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_badges" ADD "source" character varying(16) NOT NULL DEFAULT 'RULE'`,
    );
    await queryRunner.query(`ALTER TABLE "user_gamification" ADD "watch_reason" text`);
    await queryRunner.query(
      `ALTER TABLE "user_gamification" ADD "watched_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`ALTER TABLE "user_gamification" ADD "watched_by" uuid`);
    // Anti-cheat ro'yxati kuzatuvdagilarni alohida oladi.
    await queryRunner.query(
      `CREATE INDEX "idx_user_gamification_watched" ON "user_gamification" ("watched_at")
         WHERE "watched_at" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "idx_user_gamification_watched"`);
    await queryRunner.query(`ALTER TABLE "user_gamification" DROP COLUMN "watched_by"`);
    await queryRunner.query(`ALTER TABLE "user_gamification" DROP COLUMN "watched_at"`);
    await queryRunner.query(`ALTER TABLE "user_gamification" DROP COLUMN "watch_reason"`);
    await queryRunner.query(`ALTER TABLE "user_badges" DROP COLUMN "source"`);
  }
}
