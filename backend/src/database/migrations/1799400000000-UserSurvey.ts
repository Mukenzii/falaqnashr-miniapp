import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ro'yxatdan keyingi so'rovnoma (B12) — 2026-12-12.
 *
 * To'rt ixtiyoriy ustun; mavjud foydalanuvchilarda `NULL`, ya'ni
 * ilova ularga ham so'rovnomani bir marta ko'rsatadi
 * (`survey_completed_at IS NULL`). Viloyat — mavjud `region_code`.
 */
export class UserSurvey1799400000000 implements MigrationInterface {
  name = 'UserSurvey1799400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "birth_year" smallint`);
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "gender" character varying(8)`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "heard_from" character varying(32)`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "survey_completed_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "survey_completed_at"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "heard_from"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "gender"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "birth_year"`);
  }
}
