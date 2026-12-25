import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sessiyaga sahifa hisobchilarini qo'shadi (`moderation.md` §3.7.1).
 *
 * `pages_valid` yolg'iz o'zi yetmaydi: "sahifalarning yarmi juda tez
 * varaqlangan" degan signal (`autoFlagRules.fastPageTurnSharePercent`)
 * **maxraj** talab qiladi. Shuning uchun ikkita yangi ustun:
 *
 * — `pages_claimed` — ilova da'vo qilgan sahifa o'tishlari soni;
 * — `pages_fast` — ularning `minSecondsPerPage` dan tez bo'lgani.
 *
 * Eski qatorlarda ikkisi ham `0` bo'ladi, ya'ni ulush hisoblanmaydi
 * (`pagesClaimed > 0` sharti) — tarixiy sessiyalar jimgina
 * bayroqlanib qolmaydi.
 *
 * Shu bilan birga `(device_id, started_at)` indeksi qo'shiladi:
 * `MULTI_ACCOUNT_DEVICE` signali "shu qurilmada 30 kun ichida necha
 * akkaunt" deb so'raydi va bu so'rov sessiya yopilish yo'lida
 * (`POST /activity/sessions/:id/end`) hamda idle-skanerda har
 * sessiya uchun bir marta bajariladi.
 */
export class SessionPageCounters1798900000000 implements MigrationInterface {
  name = 'SessionPageCounters1798900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "activity_sessions"
         ADD COLUMN IF NOT EXISTS "pages_claimed" integer NOT NULL DEFAULT 0,
         ADD COLUMN IF NOT EXISTS "pages_fast" integer NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sessions_device"
         ON "activity_sessions" ("device_id", "started_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_sessions_device"`);
    await queryRunner.query(
      `ALTER TABLE "activity_sessions"
         DROP COLUMN IF EXISTS "pages_fast",
         DROP COLUMN IF EXISTS "pages_claimed"`,
    );
  }
}
