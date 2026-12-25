import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sign-in through the Telegram Mini App (`POST /auth/telegram`).
 *
 * 1. `users.telegram_id`: the Telegram user id, unique among active accounts
 *    (same rule as `googleId`/`appleId`).
 * 2. The `TELEGRAM` value in `users_authprovider_enum`.
 *
 * `down` does not remove the enum value: PostgreSQL has no `DROP VALUE`, and
 * recreating the type would break accounts created with `TELEGRAM`.
 */
export class TelegramLogin1800100000000 implements MigrationInterface {
  name = 'TelegramLogin1800100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."users_authprovider_enum" ADD VALUE IF NOT EXISTS 'TELEGRAM'`,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "telegram_id" character varying(20)`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_users_telegram_id" ON "users" ("telegram_id") WHERE "telegram_id" IS NOT NULL AND "deleted_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_users_telegram_id"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "telegram_id"`);
  }
}
