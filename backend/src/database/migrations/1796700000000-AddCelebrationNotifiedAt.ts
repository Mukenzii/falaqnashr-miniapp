import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `celebrations.notified_at` — yutuq bildirishnomalari outbox'i
 * (mobil feedback #9, D9-6).
 *
 * Hodisa tranzaksiya ichida yoziladi, bildirishnoma esa FCM ga
 * chiqadi: uni o'sha tranzaksiyada yuborish o'qish heartbeat'ini
 * sekinlashtirar va rollback bo'lganda **bo'lmagan yutuq** haqida
 * push ketardi. Shuning uchun skaner `NULL` qatorlarni oladi.
 *
 * **Mavjud qatorlar darhol yopiladi** (`notified_at = now()`).
 * Buzilmasa: staging va prodda to'plangan minglab eski hodisa
 * deploydan keyin birdan bildirishnoma bo'lib ketar va
 * foydalanuvchi bir yilgi yutuqlar ro'yxatini birdan olardi.
 *
 * Indeks **partial**: ishlangan qatorlar undan chiqib ketadi, ya'ni
 * indeks jadval bilan birga o'smaydi — faqat navbatdagi bir necha
 * qator qoladi.
 */
export class AddCelebrationNotifiedAt1796700000000 implements MigrationInterface {
  name = 'AddCelebrationNotifiedAt1796700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "celebrations" ADD COLUMN IF NOT EXISTS "notified_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `UPDATE "celebrations" SET "notified_at" = now() WHERE "notified_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_celebrations_notify_queue"
         ON "celebrations" ("created_at") WHERE "notified_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_celebrations_notify_queue"`);
    await queryRunner.query(`ALTER TABLE "celebrations" DROP COLUMN IF EXISTS "notified_at"`);
  }
}
