import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Avtomatik shablon kodi va push yuborilgan vaqt (§4.2, §4.3).
 *
 * Ikkala ustun ham **cheklovlarni bajarish uchun** kerak va
 * boshqa yo'l bilan hisoblab bo'lmaydi:
 *
 * - `template_code` — `templates[].dailyLimit` bitta
 *   **shablon** uchun, tur uchun emas: bitta turda bir nechta
 *   shablon bor (`ACHIEVEMENT` da beshta), ya'ni turga qarab
 *   sanash noto'g'ri chegara berardi.
 * - `pushed_at` — `limits.gamificationPushMaxPerDay` aynan
 *   **push** larni sanaydi. Faqat yozuvlarni sanasak, chegaradan
 *   oshib in-app qilib qoldirilganlar ham hisobga tushib,
 *   chegara o'zini o'zi qisqartirib borardi.
 */
export class AddNotificationTemplateCode1795500000000 implements MigrationInterface {
  name = 'AddNotificationTemplateCode1795500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "notifications"
        ADD "template_code" character varying(64),
        ADD "pushed_at" TIMESTAMP WITH TIME ZONE
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_notifications_template" ON "notifications"
         ("userId", "template_code", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_notifications_template"`);
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP COLUMN "pushed_at", DROP COLUMN "template_code"`,
    );
  }
}
