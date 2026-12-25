import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `acorn_ledger.reverses_id` bo'yicha qisman indeks.
 *
 * Tugatilgan kitoblar hisobi (marafon, nishonlar, profil) har
 * yozuv uchun "bu bekor qilinganmi?" deb so'raydi, va bu
 * tekshiruv **heartbeat tranzaksiyasi ichida**, foydalanuvchi
 * qatori qulfi ostida bajariladi. Indekssiz holatda rejalashtiruvchi
 * butun ledgerni anti-join qilardi — jadval esa har faollik
 * bilan o'sib boradi.
 *
 * Qisman (`WHERE reverses_id IS NOT NULL`): teskari yozuvlar
 * jami yozuvlarning juda kichik ulushi.
 */
export class AddLedgerReversesIndex1794000000000 implements MigrationInterface {
  name = 'AddLedgerReversesIndex1794000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "idx_acorn_ledger_reverses" ON "acorn_ledger" ("reverses_id")
         WHERE "reverses_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "idx_acorn_ledger_reverses"`);
  }
}
