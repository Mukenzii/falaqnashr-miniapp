import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUsersCreatedAtIdx1786230000001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_users_created_at" ON "users" ("created_at" DESC)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_users_created_at"`);
  }
}
