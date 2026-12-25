import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * DAU/WAU/MAU va retention uchun `user_activity_days` (B14–B16).
 *
 * Tarix ikki manbadan to'ldiriladi (Toshkent kuni):
 * - `refresh_tokens.created_at` — har login/refresh, ya'ni ilova ochilgan
 *   kun (prodda 2026-06-30 dan bor; jadval tozalanmagan);
 * - `activity_sessions.started_at` — o'qish/tinglash (v2, 2026-11-13 dan).
 * Ro'yxatdan o'tgan kun ham faol hisoblanadi (`users.created_at`).
 */
export class UserActivityDays1800000000000 implements MigrationInterface {
  name = 'UserActivityDays1800000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "user_activity_days" (
         "user_id" uuid NOT NULL,
         "day" date NOT NULL,
         CONSTRAINT "PK_user_activity_days" PRIMARY KEY ("user_id", "day")
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_user_activity_days_day" ON "user_activity_days" ("day", "user_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_activity_days" ADD CONSTRAINT "FK_user_activity_days_user"
         FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `INSERT INTO "user_activity_days" ("user_id", "day")
       SELECT DISTINCT src.user_id, (src.at AT TIME ZONE 'Asia/Tashkent')::date
         FROM (
           SELECT "userId" AS user_id, created_at AS at FROM "refresh_tokens"
           UNION ALL
           SELECT user_id, started_at FROM "activity_sessions"
           UNION ALL
           SELECT id, created_at FROM "users"
         ) src
         JOIN "users" u ON u.id = src.user_id
       ON CONFLICT DO NOTHING`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "user_activity_days"`);
  }
}
