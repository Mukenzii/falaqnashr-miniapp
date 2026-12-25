import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `subscription_plans.oldPrice` — chegirmagacha bo'lgan narx (ilovada ustidan
 * chizilgan holda ko'rinadi). Admin belgilaydi; `null` — chegirma yo'q.
 *
 * Chegirma FOIZI saqlanmaydi — u `oldPrice` va `price` dan entity darajasida
 * hisoblanadi (ikki qiymat bir-biriga mos kelmay qolmasligi uchun).
 *
 * FAQAT QO'SHISH: mavjud tariflar `NULL` oladi, ya'ni chegirmasiz ko'rinadi.
 * Eski mobil ilova yangi maydonni e'tiborsiz qoldiradi.
 */
export class AddPlanOldPrice1791700000000 implements MigrationInterface {
  name = 'AddPlanOldPrice1791700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "subscription_plans" ADD "oldPrice" integer`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "subscription_plans" DROP COLUMN "oldPrice"`);
  }
}
