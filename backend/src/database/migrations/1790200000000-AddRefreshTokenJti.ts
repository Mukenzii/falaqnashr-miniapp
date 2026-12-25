import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `refresh_tokens.jti` — sessiya identifikatori. Rotatsiya endi aynan shu
 * ustun bo'yicha ishlaydi (avval bcrypt bilan qidirilardi, bu esa bcrypt'ning
 * 72-baytlik cheklovi tufayli noto'g'ri qatorni topishi mumkin edi).
 *
 * Ustun NULL bo'lishi mumkin — mavjud sessiyalar shu holda qoladi va eski
 * (legacy) yo'l bilan ishlaydi; keyingi yangilashda jti bilan yoziladi.
 * Mavjud yozuvlar o'chirilmaydi va o'zgartirilmaydi.
 */
export class AddRefreshTokenJti1790200000000 implements MigrationInterface {
  name = 'AddRefreshTokenJti1790200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "refresh_tokens" ADD "jti" uuid`);
    await queryRunner.query(`CREATE INDEX "IDX_refresh_tokens_jti" ON "refresh_tokens" ("jti")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_refresh_tokens_jti"`);
    await queryRunner.query(`ALTER TABLE "refresh_tokens" DROP COLUMN "jti"`);
  }
}
