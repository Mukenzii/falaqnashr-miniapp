import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yopilgan reyting davrlari va snapshot (social.md §8.1).
 *
 * Davr tugagach reyting **muzlatiladi**: sovrin shu qatorlarga
 * tayanadi va keyingi hech qanday hodisa uni o'zgartirmaydi
 * (BACKEND_API §4.6 — kechikkan ochko yopilgan davrga
 * qo'shilmaydi).
 *
 * Faqat GLOBAL davrlar yopiladi: do'stlar reytingi nisbiy va
 * umumiy snapshotga ega emas.
 */
export class AddLeaderboardPeriods1794500000000 implements MigrationInterface {
  name = 'AddLeaderboardPeriods1794500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "leaderboard_periods" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "scope" character varying(16) NOT NULL,
        "period" character varying(16) NOT NULL,
        "period_key" character varying(16) NOT NULL,
        "start_day" date NOT NULL,
        "end_day" date NOT NULL,
        "starts_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "ends_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "closed_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "status" character varying(16) NOT NULL DEFAULT 'CLOSED',
        "participants" integer NOT NULL DEFAULT 0,
        "announced_at" TIMESTAMP WITH TIME ZONE,
        "announced_by" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_leaderboard_periods" PRIMARY KEY ("id")
      )
    `);
    // Bir davr — bitta qator; yopish ishi takror ishga tushsa ham.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_leaderboard_periods_key"
        ON "leaderboard_periods" ("scope", "period", "period_key")
    `);
    await queryRunner.query(`
      CREATE TABLE "leaderboard_snapshots" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "period_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "rank" integer NOT NULL,
        "points" integer NOT NULL,
        "minutes" integer NOT NULL DEFAULT 0,
        "first_reached_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_leaderboard_snapshots" PRIMARY KEY ("id"),
        CONSTRAINT "FK_leaderboard_snapshots_period" FOREIGN KEY ("period_id")
          REFERENCES "leaderboard_periods"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_leaderboard_snapshots_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_leaderboard_snapshots_user"
        ON "leaderboard_snapshots" ("period_id", "user_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_leaderboard_snapshots_rank"
        ON "leaderboard_snapshots" ("period_id", "rank")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "leaderboard_snapshots"`);
    await queryRunner.query(`DROP TABLE "leaderboard_periods"`);
  }
}
