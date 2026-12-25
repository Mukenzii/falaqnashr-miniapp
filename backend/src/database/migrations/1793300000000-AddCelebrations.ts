import { MigrationInterface, QueryRunner } from 'typeorm';

/** Bayram hodisalari (BACKEND_API.md §3.10). */
export class AddCelebrations1793300000000 implements MigrationInterface {
  name = 'AddCelebrations1793300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."celebrations_type_enum" AS ENUM(
        'GOAL_REACHED', 'STREAK_MILESTONE', 'LEVEL_UP', 'BADGE_UNLOCKED', 'BOOK_FINISHED',
        'GIFT_READY', 'REWARD_UNLOCKED', 'REVIEW_APPROVED', 'INVITE_QUALIFIED',
        'LEADERBOARD_WIN', 'STREAK_RESET', 'FREEZE_USED')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."celebrations_display_enum" AS ENUM('MODAL', 'BANNER', 'TOAST')`,
    );
    await queryRunner.query(`
      CREATE TABLE "celebrations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "type" "public"."celebrations_type_enum" NOT NULL,
        "display" "public"."celebrations_display_enum" NOT NULL,
        "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "priority" integer NOT NULL DEFAULT 0,
        "idempotency_key" character varying(200) NOT NULL,
        "acked_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_celebrations" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_celebrations_idempotency" UNIQUE ("idempotency_key")
      )
    `);
    // `GET /me/celebrations?status=pending` shu indeks bilan ishlaydi.
    await queryRunner.query(
      `CREATE INDEX "IDX_celebrations_user_acked" ON "celebrations" ("user_id", "acked_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE "celebrations" ADD CONSTRAINT "FK_celebrations_user"
       FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "celebrations"`);
    await queryRunner.query(`DROP TYPE "public"."celebrations_display_enum"`);
    await queryRunner.query(`DROP TYPE "public"."celebrations_type_enum"`);
  }
}
