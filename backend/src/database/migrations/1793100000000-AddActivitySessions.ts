import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * O'qish sessiyalari, qabul qilingan oraliqlar va kunlik yig'indi
 * (BACKEND_API.md §4.8).
 */
export class AddActivitySessions1793100000000 implements MigrationInterface {
  name = 'AddActivitySessions1793100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."activity_sessions_format_enum" AS ENUM('AUDIO', 'EBOOK')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."activity_sessions_closed_by_enum" AS ENUM('CLIENT', 'TIMEOUT', 'ACCESS_LOST')`,
    );
    await queryRunner.query(`
      CREATE TABLE "activity_sessions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "client_session_id" character varying(64) NOT NULL,
        "book_id" uuid NOT NULL,
        "edition_id" uuid,
        "format" "public"."activity_sessions_format_enum" NOT NULL,
        "device_id" character varying(128),
        "started_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "ended_at" TIMESTAMP WITH TIME ZONE,
        "closed_by" "public"."activity_sessions_closed_by_enum",
        "last_heartbeat_at" TIMESTAMP WITH TIME ZONE,
        "access_checked_at" TIMESTAMP WITH TIME ZONE,
        "last_seq" integer NOT NULL DEFAULT 0,
        "raw_seconds" integer NOT NULL DEFAULT 0,
        "accepted_seconds" integer NOT NULL DEFAULT 0,
        "pages_valid" integer NOT NULL DEFAULT 0,
        "start_percent" numeric(5,2),
        "end_percent" numeric(5,2),
        "flags" text array NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_activity_sessions" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_activity_sessions_user_client" ON "activity_sessions" ("user_id", "client_session_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_activity_sessions_user_started" ON "activity_sessions" ("user_id", "started_at")`,
    );
    // Yopilmagan sessiyalarni idle-timeout skaneri shu indeks bilan topadi.
    await queryRunner.query(
      `CREATE INDEX "IDX_activity_sessions_open" ON "activity_sessions" ("last_heartbeat_at") WHERE "ended_at" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "activity_sessions" ADD CONSTRAINT "FK_activity_sessions_user"
       FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "activity_sessions" ADD CONSTRAINT "FK_activity_sessions_book"
       FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "activity_sessions" ADD CONSTRAINT "FK_activity_sessions_edition"
       FOREIGN KEY ("edition_id") REFERENCES "book_editions"("id") ON DELETE SET NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE "activity_intervals" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "session_id" uuid NOT NULL,
        "from_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "to_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "PK_activity_intervals" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_activity_intervals_user_to" ON "activity_intervals" ("user_id", "to_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE "activity_intervals" ADD CONSTRAINT "FK_activity_intervals_user"
       FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "activity_intervals" ADD CONSTRAINT "FK_activity_intervals_session"
       FOREIGN KEY ("session_id") REFERENCES "activity_sessions"("id") ON DELETE CASCADE`,
    );

    await queryRunner.query(`
      CREATE TABLE "daily_activity" (
        "user_id" uuid NOT NULL,
        "day_key" character varying(10) NOT NULL,
        "reading_seconds" integer NOT NULL DEFAULT 0,
        "listening_seconds" integer NOT NULL DEFAULT 0,
        "valid_minutes" integer NOT NULL DEFAULT 0,
        "pages" integer NOT NULL DEFAULT 0,
        "goal_minutes_snapshot" integer,
        "goal_met" boolean NOT NULL DEFAULT false,
        "frozen" boolean NOT NULL DEFAULT false,
        "acorns" integer NOT NULL DEFAULT 0,
        "first_goal_at" TIMESTAMP WITH TIME ZONE,
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_daily_activity" PRIMARY KEY ("user_id", "day_key")
      )
    `);
    await queryRunner.query(
      `ALTER TABLE "daily_activity" ADD CONSTRAINT "FK_daily_activity_user"
       FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "daily_activity"`);
    await queryRunner.query(`DROP TABLE "activity_intervals"`);
    await queryRunner.query(`DROP TABLE "activity_sessions"`);
    await queryRunner.query(`DROP TYPE "public"."activity_sessions_closed_by_enum"`);
    await queryRunner.query(`DROP TYPE "public"."activity_sessions_format_enum"`);
  }
}
