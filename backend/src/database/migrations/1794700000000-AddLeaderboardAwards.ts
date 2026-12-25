import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * G'olibga berilgan sovrinlar (BACKEND_API.md §3.15).
 *
 * `rewards` — ilovaga ko'rinadigan ro'yxat, `reward_specs` —
 * aslida beriladigan narsalar (nishon kodi, obuna kunlari).
 * Ikkisi **alohida**: aralashtirilsa ichki kodlar ommaviy
 * javobga sizib ketardi.
 */
export class AddLeaderboardAwards1794700000000 implements MigrationInterface {
  name = 'AddLeaderboardAwards1794700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "leaderboard_awards" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "period_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "scope" character varying(16) NOT NULL,
        "period" character varying(16) NOT NULL,
        "period_key" character varying(16) NOT NULL,
        "rank" integer NOT NULL,
        "points" integer NOT NULL,
        "participants" integer NOT NULL DEFAULT 0,
        "rewards" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "reward_specs" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "status" character varying(16) NOT NULL DEFAULT 'PENDING_CLAIM',
        "claimed_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_leaderboard_awards" PRIMARY KEY ("id"),
        CONSTRAINT "FK_leaderboard_awards_period" FOREIGN KEY ("period_id")
          REFERENCES "leaderboard_periods"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_leaderboard_awards_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    // Bir davrda bir foydalanuvchiga bitta sovrin: e'lon ikki
    // marta chaqirilsa ham ikkinchisi yozilmaydi.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_leaderboard_awards_user"
        ON "leaderboard_awards" ("period_id", "user_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_leaderboard_awards_user_status"
        ON "leaderboard_awards" ("user_id", "status")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "leaderboard_awards"`);
  }
}
