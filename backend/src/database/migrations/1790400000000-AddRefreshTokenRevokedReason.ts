import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `refresh_tokens.revokedReason` — sessiya nima uchun bekor qilingani
 * (ROTATED / DEVICE_LIMIT / LOGOUT). Klient "boshqa qurilmadan kirildi" degan
 * aniq xabarni ko'rsatishi uchun (`SESSION_REPLACED` kodi).
 *
 * Ustun NULL bo'lishi mumkin — mavjud yozuvlar shu holda qoladi va eski
 * (umumiy 401) xatti-harakat bilan ishlaydi. Ma'lumot o'chirilmaydi.
 */
export class AddRefreshTokenRevokedReason1790400000000 implements MigrationInterface {
  name = 'AddRefreshTokenRevokedReason1790400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" ADD "revokedReason" character varying(20)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "refresh_tokens" DROP COLUMN "revokedReason"`);
  }
}
