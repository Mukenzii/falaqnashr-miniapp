import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Eksklyuziv kitobning obunaga o'tish sanasi (B6) — 2026-12-12.
 * Bo'sh: deploydan keyin hech bir kitob o'z-o'zidan o'tmaydi.
 */
export class BookSubscriptionFrom1799600000000 implements MigrationInterface {
  name = 'BookSubscriptionFrom1799600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "books" ADD COLUMN IF NOT EXISTS "subscription_from" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "books" DROP COLUMN IF EXISTS "subscription_from"`);
  }
}
