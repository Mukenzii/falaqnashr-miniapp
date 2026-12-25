import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Obunaga bog'langan referal dasturi (B11) — 2026-12-12.
 *
 * - `invites.trial_subscription_id` — do'stga berilgan sinov obunasi;
 * - `referral_subscription_rewards` — taklif qilganga berilgan
 *   "5 ta do'st → 90 kun" mukofotlari (bosqich bo'yicha noyob).
 */
export class ReferralSubscriptionProgram1799800000000 implements MigrationInterface {
  name = 'ReferralSubscriptionProgram1799800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invites" ADD COLUMN IF NOT EXISTS "trial_subscription_id" uuid`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "referral_subscription_rewards" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "inviter_id" uuid NOT NULL,
        "milestone" integer NOT NULL,
        "paid_friends" integer NOT NULL,
        "days" integer NOT NULL,
        "subscription_id" uuid NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_referral_subscription_rewards" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_referral_subscription_rewards_milestone"
         ON "referral_subscription_rewards" ("inviter_id", "milestone")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "referral_subscription_rewards"`);
    await queryRunner.query(`ALTER TABLE "invites" DROP COLUMN IF EXISTS "trial_subscription_id"`);
  }
}
