import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sovg'a obunasi (B13) — 2026-12-12.
 *
 * - `subscription_gifts` jadvali;
 * - Payme buyurtma turiga `gift` qiymati (`payme_transactions` va
 *   `payme_receipts` enum'lari).
 *
 * `ALTER TYPE ... ADD VALUE` PostgreSQL 12+ da tranzaksiya ichida
 * ishlaydi (yangi qiymat shu tranzaksiyada ishlatilmaydi — bu yerda
 * ishlatilmaydi ham). `down` enum qiymatini olib tashlamaydi:
 * Postgres buni qo'llamaydi, qiymat esa zararsiz.
 */
export class SubscriptionGifts1799700000000 implements MigrationInterface {
  name = 'SubscriptionGifts1799700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."payme_transactions_ordertype_enum" ADD VALUE IF NOT EXISTS 'gift'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."payme_receipts_ordertype_enum" ADD VALUE IF NOT EXISTS 'gift'`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "subscription_gifts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        "buyer_id" uuid NOT NULL,
        "plan_id" uuid NOT NULL,
        "amount" integer NOT NULL,
        "status" character varying(16) NOT NULL DEFAULT 'PENDING',
        "code" character varying(16) NOT NULL,
        "recipient_phone" character varying(16),
        "message" character varying(200),
        "txn_id" character varying,
        "paid_at" TIMESTAMP WITH TIME ZONE,
        "redeem_by" TIMESTAMP WITH TIME ZONE,
        "redeemed_by_id" uuid,
        "redeemed_at" TIMESTAMP WITH TIME ZONE,
        "redeemed_subscription_id" uuid,
        CONSTRAINT "PK_subscription_gifts" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_subscription_gifts_code" ON "subscription_gifts" ("code")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_subscription_gifts_buyer" ON "subscription_gifts" ("buyer_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_subscription_gifts_recipient_phone" ON "subscription_gifts" ("recipient_phone")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "subscription_gifts"`);
  }
}
