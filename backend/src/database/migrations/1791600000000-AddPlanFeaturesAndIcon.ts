import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tarif kartasidagi matnlarni adminkadan boshqariladigan qilish:
 * `features` (afzalliklar ro'yxati, ko'p tilli) va `iconUrl` (tarif ikonkasi).
 * Avval bular mobil ilovada qotib yozilgan edi.
 *
 * FAQAT QO'SHISH: mavjud tariflar `features = []`, `iconUrl = NULL` oladi.
 * Hech qanday ustun o'zgarmaydi va o'chirilmaydi — eski mobil ilova javobdagi
 * yangi maydonlarni e'tiborsiz qoldiradi, ya'ni ishlashda davom etadi.
 */
export class AddPlanFeaturesAndIcon1791600000000 implements MigrationInterface {
  name = 'AddPlanFeaturesAndIcon1791600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "subscription_plans" ADD "features" jsonb NOT NULL DEFAULT '[]'::jsonb`,
    );
    await queryRunner.query(`ALTER TABLE "subscription_plans" ADD "iconUrl" character varying`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "subscription_plans" DROP COLUMN "iconUrl"`);
    await queryRunner.query(`ALTER TABLE "subscription_plans" DROP COLUMN "features"`);
  }
}
