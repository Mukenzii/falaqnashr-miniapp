import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `encrypted_assets.conversion` — Word (DOC/DOCX) → EPUB avtomat konvertatsiya
 * natijasi (asl MIME/hajm, boblar, tanilmagan uslublar). Faqat Word'dan
 * yuklangan asset'larda to'ladi; mavjud yozuvlar NULL qoladi.
 */
export class AddAssetConversionInfo1790300000000 implements MigrationInterface {
  name = 'AddAssetConversionInfo1790300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "encrypted_assets" ADD "conversion" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "encrypted_assets" DROP COLUMN "conversion"`);
  }
}
