import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qo'lda yuborishning identifikatori (§8).
 *
 * Nega kerak: jim soatlarda push kechiktiriladi va ikkinchi
 * yurish "kim yozuv olgan edi" degan savolga javob berishi
 * kerak. Vaqt bo'yicha taxmin qilish yaramaydi — o'sha oynada
 * boshqa yuborish yoki tizim bildirishnomasi ham bo'lishi
 * mumkin va push begona odamlarga ketardi.
 *
 * Unikal indeks qo'shimcha foyda beradi: ish qayta yuborilsa
 * (worker uzilib, BullMQ takrorlasa) o'sha foydalanuvchiga
 * ikkinchi yozuv yaratilmaydi.
 */
export class AddNotificationSendId1795400000000 implements MigrationInterface {
  name = 'AddNotificationSendId1795400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notifications" ADD "send_id" uuid`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_notifications_send" ON "notifications" ("userId", "send_id")
         WHERE "send_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "UQ_notifications_send"`);
    await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN "send_id"`);
  }
}
