import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tarifning v2 ko'rinish maydonlari (BACKEND_API.md §3.30):
 * `tier`, `periodMonths`, `badge`, `isRecommended`.
 *
 * Faqat qo'shish. Mavjud tariflar `null` oladi — admin ularni paneldan
 * to'ldiradi; ilova bu maydonlarni hali o'qimaydi, shuning uchun bo'sh
 * qiymat hech narsani buzmaydi. Kirish huquqiga ta'sir qilmaydi: uning
 * yagona manbai `formats` ustuni, u o'zgarmaydi.
 */
export class AddPlanV2Fields1792000000000 implements MigrationInterface {
  name = 'AddPlanV2Fields1792000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "subscription_plans_tier_enum" AS ENUM('SILVER', 'GOLD')`);
    await queryRunner.query(
      `ALTER TABLE "subscription_plans" ADD "tier" "subscription_plans_tier_enum"`,
    );
    await queryRunner.query(`ALTER TABLE "subscription_plans" ADD "periodMonths" integer`);
    await queryRunner.query(`ALTER TABLE "subscription_plans" ADD "badge" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "subscription_plans" ADD "isRecommended" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "subscription_plans" DROP COLUMN "isRecommended"`);
    await queryRunner.query(`ALTER TABLE "subscription_plans" DROP COLUMN "badge"`);
    await queryRunner.query(`ALTER TABLE "subscription_plans" DROP COLUMN "periodMonths"`);
    await queryRunner.query(`ALTER TABLE "subscription_plans" DROP COLUMN "tier"`);
    await queryRunner.query(`DROP TYPE "subscription_plans_tier_enum"`);
  }
}
