import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds the `TELEGRAM` (Telegram Mini App) value to `devices.platform`.
 *
 * `down` is empty: PostgreSQL cannot remove an enum value, and recreating the
 * type would break devices registered as `TELEGRAM`.
 */
export class DevicePlatformTelegram1800200000000 implements MigrationInterface {
  name = 'DevicePlatformTelegram1800200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."devices_platform_enum" ADD VALUE IF NOT EXISTS 'TELEGRAM'`,
    );
  }

  public async down(): Promise<void> {
    // Intentionally empty; see the comment above.
  }
}
