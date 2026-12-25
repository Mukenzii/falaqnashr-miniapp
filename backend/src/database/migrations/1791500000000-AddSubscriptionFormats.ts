import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Obuna tariflarini formatga ajratish: `subscription_plans.formats` (tarif
 * nimani qamraydi) va `user_subscriptions.formats` (xarid vaqtidagi snapshot,
 * `amount` kabi).
 *
 * MAVJUD MA'LUMOT TO'LIQ SAQLANADI: ikkala jadvaldagi barcha qatorlar
 * `["AUDIO","EBOOK"]` bilan to'ldiriladi, ya'ni hozirgi obunachilar
 * avvalgidek ikkala formatni oladi. Hech narsa o'chirilmaydi.
 */
export class AddSubscriptionFormats1791500000000 implements MigrationInterface {
  name = 'AddSubscriptionFormats1791500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "subscription_plans" ADD "formats" jsonb`);
    await queryRunner.query(`ALTER TABLE "user_subscriptions" ADD "formats" jsonb`);

    // Mavjud tariflar va obunalar — to'liq (ikkala format).
    await queryRunner.query(
      `UPDATE "subscription_plans" SET "formats" = '["AUDIO","EBOOK"]'::jsonb WHERE "formats" IS NULL`,
    );
    await queryRunner.query(
      `UPDATE "user_subscriptions" SET "formats" = '["AUDIO","EBOOK"]'::jsonb WHERE "formats" IS NULL`,
    );

    // Tarifda ustun majburiy (entity'da `formats: BookFormat[]`), shuning uchun
    // default + NOT NULL. Obunada esa nullable qoladi (eski yozuvlar uchun kod
    // null'ni ham "ikkalasi" deb o'qiydi).
    await queryRunner.query(
      `ALTER TABLE "subscription_plans" ALTER COLUMN "formats" SET DEFAULT '["AUDIO","EBOOK"]'::jsonb`,
    );
    await queryRunner.query(`ALTER TABLE "subscription_plans" ALTER COLUMN "formats" SET NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user_subscriptions" DROP COLUMN "formats"`);
    await queryRunner.query(`ALTER TABLE "subscription_plans" DROP COLUMN "formats"`);
  }
}
