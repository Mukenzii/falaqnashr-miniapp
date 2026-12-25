import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hisoblangan yil yakuni (BACKEND_API.md §3.16).
 *
 * Statistika keshlanadi: butun yilni har so'rovda qayta yig'ish
 * qimmat, yil esa tugagandan keyin o'zgarmaydi.
 */
export class AddWrappedReports1794900000000 implements MigrationInterface {
  name = 'AddWrappedReports1794900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "wrapped_reports" (
        "user_id" uuid NOT NULL,
        "year" integer NOT NULL,
        "payload" jsonb NOT NULL,
        "minutes" integer NOT NULL DEFAULT 0,
        "computed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_wrapped_reports" PRIMARY KEY ("user_id", "year"),
        CONSTRAINT "FK_wrapped_reports_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    // Persentil yil bo'yicha hisoblanadi.
    await queryRunner.query(
      `CREATE INDEX "IDX_wrapped_reports_year" ON "wrapped_reports" ("year", "minutes")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "wrapped_reports"`);
  }
}
