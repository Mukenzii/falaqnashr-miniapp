import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qurilma limiti (B9, taqdimot 3.3, qaror 2026-12-12: 2 qurilma, eski va
 * yangi foydalanuvchilarga birdek).
 *
 * 1. `devices.model` — "Qurilmalarim" ro'yxatida ko'rinadigan nom.
 * 2. Limitdan ortiq faol sessiyalar chiqariladi (har foydalanuvchida eng
 *    yangi 2 ta **qurilma** qoladi). Prodda 2026-12-12 da 3 ta shunday akkaunt bor
 *    edi. Sabab `DEVICE_LIMIT` — chiqarilgan qurilma keyingi refreshda
 *    `SESSION_REPLACED` oladi va foydalanuvchiga tushuntiriladi.
 *    Qaytarib bo'lmaydi: `down` faqat ustunni olib tashlaydi.
 */
export class DeviceLimitAsk1799900000000 implements MigrationInterface {
  name = 'DeviceLimitAsk1799900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "devices" ADD "model" character varying(100)`);
    await queryRunner.query(
      // Qurilma bo'yicha: bir qurilmadagi bir nechta faol qator (grace-
      // refresh) bitta qurilma sanaladi; `deviceId` siz qator — alohida.
      `WITH active AS (
         SELECT id, "userId", COALESCE("deviceId", id::text) AS device, created_at
           FROM "refresh_tokens"
          WHERE "revokedAt" IS NULL AND "expiresAt" > now()
       ), ranked AS (
         SELECT "userId", device,
                row_number() OVER (PARTITION BY "userId" ORDER BY max(created_at) DESC) AS rn
           FROM active
          GROUP BY "userId", device
       )
       UPDATE "refresh_tokens" r
          SET "revokedAt" = now(), "revokedReason" = 'DEVICE_LIMIT'
         FROM active a
         JOIN ranked k ON k."userId" = a."userId" AND k.device = a.device
        WHERE r.id = a.id AND k.rn > 2`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "devices" DROP COLUMN "model"`);
  }
}
