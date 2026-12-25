import { MigrationInterface, QueryRunner } from 'typeorm';

export class CleanupDuplicateFcmTokens1787658600000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Bir xil user_id va fcm_token bo'lgan yozuvlardan eng yangisini qoldirib,
    // qolganlaridan fcm_token'ni tozalaymiz (dublikat push yuborilishining oldini olish uchun).
    await queryRunner.query(`
      UPDATE devices d
      SET "fcmToken" = NULL
      FROM devices keep
      WHERE d."userId" = keep."userId"
        AND d."fcmToken" = keep."fcmToken"
        AND d."fcmToken" IS NOT NULL
        AND d.updated_at < keep.updated_at;
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Tozalangan tokenlarni qaytarish talab etilmaydi.
  }
}
