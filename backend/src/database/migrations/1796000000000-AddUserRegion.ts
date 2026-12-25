import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Foydalanuvchi profilidagi viloyat (Qaror Q6).
 *
 * Faqat **kod** saqlanadi (ISO 3166-2:UZ), nom esa `regions`
 * sozlamasidan har javobda olinadi: nom tuzatilsa profil darhol
 * yangisini ko'rsatishi kerak. FK yo'q — ro'yxat sozlamada,
 * jadvalda emas (loyihadagi naqsh: `acorn_ledger.code`,
 * `user_badges.badgeCode`).
 *
 * Yetkazib berish yozuvidagi `shipping.regionName` esa **snapshot**
 * bo'lib qoladi — u chop etilgan pochta yorlig'iga bog'liq.
 */
export class AddUserRegion1796000000000 implements MigrationInterface {
  name = 'AddUserRegion1796000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD "region_code" character varying(8)`);

    // Reytingda viloyat ko'rsatish uchun `users` allaqachon
    // qo'shiladi, shuning uchun alohida indeks kerak emas.
    // Viloyat bo'yicha **filtr** qo'shilsa (REGION_* reyting
    // turlari) shunda qo'shiladi.
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "region_code"`);
  }
}
