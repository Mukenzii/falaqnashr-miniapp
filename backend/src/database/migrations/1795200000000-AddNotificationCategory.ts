import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bildirishnomaning **ustun yozilgan** kategoriyasi (§8).
 *
 * Odatda kategoriya turdan hosil qilinadi (`categoryOf`) va
 * saqlanmaydi: ikkita manba bo'lsa ular bir-biridan ajralib
 * ketardi. Lekin qo'lda yuborishda admin uni almashtira oladi
 * (masalan `SYSTEM` turidagi xabarni "Yangiliklar" tabiga
 * qo'yish), shuning uchun ustun **nullable**: `null` — "turdan
 * ol", qiymat bor bo'lsa — adminning aniq tanlovi.
 */
export class AddNotificationCategory1795200000000 implements MigrationInterface {
  name = 'AddNotificationCategory1795200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notifications" ADD "category" character varying(16)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN "category"`);
  }
}
