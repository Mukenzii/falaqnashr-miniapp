import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * G'olib nomzodlari va davrning ko'rib chiqish maydonlari
 * (social.md §8).
 *
 * `leaderboard_periods.tiers` — davr yopilgandagi sovrin
 * jadvalining render qilingan nusxasi: shablon keyin o'zgarsa
 * ham g'olib o'sha paytdagi va'da bo'yicha oladi (§5.4).
 */
export class AddLeaderboardWinners1794600000000 implements MigrationInterface {
  name = 'AddLeaderboardWinners1794600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "leaderboard_periods"
        ADD "tiers" jsonb NOT NULL DEFAULT '[]'::jsonb,
        ADD "requires_review" boolean NOT NULL DEFAULT false,
        ADD "review_deadline" TIMESTAMP WITH TIME ZONE
    `);

    await queryRunner.query(`
      CREATE TABLE "leaderboard_winners" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "period_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "snapshot_rank" integer NOT NULL,
        "points" integer NOT NULL,
        "minutes" integer NOT NULL DEFAULT 0,
        "status" character varying(16) NOT NULL DEFAULT 'PENDING',
        "reason" text,
        "decided_by" uuid,
        "decided_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_leaderboard_winners" PRIMARY KEY ("id"),
        CONSTRAINT "FK_leaderboard_winners_period" FOREIGN KEY ("period_id")
          REFERENCES "leaderboard_periods"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_leaderboard_winners_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_leaderboard_winners_user"
        ON "leaderboard_winners" ("period_id", "user_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_leaderboard_winners_period"
        ON "leaderboard_winners" ("period_id", "snapshot_rank")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "leaderboard_winners"`);
    await queryRunner.query(`
      ALTER TABLE "leaderboard_periods"
        DROP COLUMN "tiers",
        DROP COLUMN "requires_review",
        DROP COLUMN "review_deadline"
    `);
  }
}
