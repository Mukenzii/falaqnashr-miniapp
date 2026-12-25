import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sessiyada berilgan yong'oq (BACKEND_API.md §4.2
 * `session.acornsEarned`).
 *
 * Ledger yig'indisidan hisoblash mumkin edi, lekin u har
 * heartbeat'da `session_id` bo'yicha qo'shimcha so'rov talab
 * qilardi — hisobchi arzonroq.
 */
export class AddSessionAcorns1793400000000 implements MigrationInterface {
  name = 'AddSessionAcorns1793400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "activity_sessions" ADD "acorns_earned" integer NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "activity_sessions" DROP COLUMN "acorns_earned"`);
  }
}
