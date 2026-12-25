import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Promokodni to'lov oqimiga ulash (B1, qaror 2026-12-12).
 *
 * To'rtta ustun qo'shiladi, hech qaysi qator o'zgarmaydi:
 *
 * 1. `promo_codes.min_final_amount` — yakuniy narxning pastki
 *    chegarasi. Chegirmalar ustma-ust tushadigan bo'lgani uchun
 *    kerak (promokod + tarifning o'z chegirmasi).
 * 2. `promo_redemptions.order_id` — qaysi **buyurtma** (obuna yoki
 *    xarid qatori). To'lov o'tganda yoki qaytarilganda shu bo'yicha
 *    topiladi. Partial unique: bitta buyurtmaga ikki chegirma yo'q.
 * 3. `user_subscriptions.charge_amount` + `promo_code_id` — chegirmali
 *    summa Payme chekidan **oldin** kerak bo'ladi, u paytda qator hali
 *    `PENDING` va `amount` yozilmagan.
 * 4. `purchases.promo_code_id` — xarid qatorida `amount` allaqachon
 *    chegirmadan keyingi summa, shuning uchun faqat kod izi.
 *
 * Orqaga qaytarish xavfsiz: eski kod bu ustunlarni o'qimaydi.
 */
export class PromoCheckout1799100000000 implements MigrationInterface {
  name = 'PromoCheckout1799100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "promo_codes" ADD COLUMN IF NOT EXISTS "min_final_amount" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "promo_redemptions" ADD COLUMN IF NOT EXISTS "order_id" uuid`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_promo_redemptions_order"
         ON "promo_redemptions" ("order_id") WHERE "order_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" ADD COLUMN IF NOT EXISTS "charge_amount" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" ADD COLUMN IF NOT EXISTS "promo_code_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "promo_code_id" uuid`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "purchases" DROP COLUMN IF EXISTS "promo_code_id"`);
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" DROP COLUMN IF EXISTS "promo_code_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" DROP COLUMN IF EXISTS "charge_amount"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_promo_redemptions_order"`);
    await queryRunner.query(`ALTER TABLE "promo_redemptions" DROP COLUMN IF EXISTS "order_id"`);
    await queryRunner.query(`ALTER TABLE "promo_codes" DROP COLUMN IF EXISTS "min_final_amount"`);
  }
}
