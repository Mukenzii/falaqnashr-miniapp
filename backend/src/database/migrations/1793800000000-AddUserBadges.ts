import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Berilgan nishonlar va ularning kamyobligi (BACKEND_API.md §3.7).
 *
 * Kalit `(user_id, code)` — nishon bir marta beriladi. `code` FK
 * emas: ta'riflar `settings.badges` da yashaydi va admin ularni
 * arxivlashi mumkin, berilgan nishon esa foydalanuvchida qolishi
 * kerak (gamification-catalog.md §1).
 */
export class AddUserBadges1793800000000 implements MigrationInterface {
  name = 'AddUserBadges1793800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "user_badges" (
        "user_id" uuid NOT NULL,
        "code" character varying(64) NOT NULL,
        "unlocked_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "reward_acorns" integer NOT NULL DEFAULT 0,
        CONSTRAINT "PK_user_badges" PRIMARY KEY ("user_id", "code"),
        CONSTRAINT "FK_user_badges_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    // Kamyoblik cron'i kod bo'yicha sanaydi, profil esa oxirgi
    // ochilganlarni ko'rsatadi.
    await queryRunner.query(
      `CREATE INDEX "idx_user_badges_unlocked_at" ON "user_badges" ("unlocked_at")`,
    );

    // Kamyoblik ("o'quvchilarning atigi 12% ida bor") kunlik cron
    // bilan hisoblanadi: har `GET /me/badges` da butun jadvalni
    // sanash qimmat va natija kun davomida deyarli o'zgarmaydi.
    await queryRunner.query(`
      CREATE TABLE "badge_rarity" (
        "code" character varying(64) NOT NULL,
        "percent" smallint NOT NULL,
        "computed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_badge_rarity" PRIMARY KEY ("code")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "badge_rarity"`);
    await queryRunner.query(`DROP TABLE "user_badges"`);
  }
}
