import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tarifning kirish narxi (B4) va voris tarif (B3) — 2026-12-12.
 *
 * Uchala ustun ham ixtiyoriy va mavjud tariflarda `NULL`: kirish narxi
 * yo'q, voris yo'q — ya'ni migratsiyadan keyin hech narsa o'zgarmaydi.
 * Yangi narxlar va Gold/Silver → yangi tarif bog'lanishi adminkadan
 * qo'yiladi (`ADMIN_PANEL.md` §2.24a).
 */
export class PlanIntroAndSuccessor1799300000000 implements MigrationInterface {
  name = 'PlanIntroAndSuccessor1799300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "subscription_plans" ADD COLUMN IF NOT EXISTS "intro_price" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscription_plans" ADD COLUMN IF NOT EXISTS "intro_window_hours" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscription_plans" ADD COLUMN IF NOT EXISTS "successor_plan_id" uuid`,
    );
    // Kirish narxi qo'llangan buyurtma belgisi — to'lov paytida qayta
    // tekshirish uchun. Mavjud qatorlarda `false`: ular kirish narxisiz.
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" ADD COLUMN IF NOT EXISTS "intro_price_applied" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" DROP COLUMN IF EXISTS "intro_price_applied"`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscription_plans" DROP COLUMN IF EXISTS "successor_plan_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscription_plans" DROP COLUMN IF EXISTS "intro_window_hours"`,
    );
    await queryRunner.query(`ALTER TABLE "subscription_plans" DROP COLUMN IF EXISTS "intro_price"`);
  }
}
