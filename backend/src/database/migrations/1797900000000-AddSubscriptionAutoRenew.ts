import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Avtomatik yangilash uchun maydonlar (`user_subscriptions`).
 *
 * `autoRenew` ustuni allaqachon bor edi (v1 dan qolgan, hamma yozuvda
 * `false`) — unga tegilmaydi. Yangisi uchtasi:
 * - `renewCardId` — pul yechiladigan karta (o'chirilsa `NULL`);
 * - `renewAttempts` — ketma-ket muvaffaqiyatsiz urinishlar;
 * - `renewedFromId` — bu qator qaysi obunani yangilayotgani.
 *
 * Mavjud obunalarga ta'siri **yo'q**: uchala ustun `NULL`/`0` bilan
 * qo'shiladi va `autoRenew` hech kimda yoqilmaydi. Avtomatik yangilashni
 * foydalanuvchi o'zi yoqadi (`PATCH /subscriptions/me/auto-renew`).
 *
 * Partial indeks skaner uchun: `autoRenew = true` qatorlar juda kam.
 */
export class AddSubscriptionAutoRenew1797900000000 implements MigrationInterface {
  name = 'AddSubscriptionAutoRenew1797900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user_subscriptions"
        ADD COLUMN "renewCardId" uuid,
        ADD COLUMN "renewAttempts" integer NOT NULL DEFAULT 0,
        ADD COLUMN "renewedFromId" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "user_subscriptions"
        ADD CONSTRAINT "FK_user_subscriptions_renew_card" FOREIGN KEY ("renewCardId")
        REFERENCES "payme_cards"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "user_subscriptions"
        ADD CONSTRAINT "FK_user_subscriptions_renewed_from" FOREIGN KEY ("renewedFromId")
        REFERENCES "user_subscriptions"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_user_subscriptions_auto_renew"
        ON "user_subscriptions" ("expiresAt")
        WHERE "autoRenew" = true
    `);
    // **Partial unique** — butunlik cheklovi: bir obunaga faqat bitta
    // tirik yangilanish. `PENDING` **va** `ACTIVE` ni qamraydi: faqat
    // `PENDING` bo'lsa, yangilanish faollashgandan keyin cheklov
    // ishlamay qolib, ertasi kungi yurish yana pul yechardi.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_user_subscriptions_live_renewal"
        ON "user_subscriptions" ("renewedFromId")
        WHERE "status" IN ('PENDING', 'ACTIVE') AND "renewedFromId" IS NOT NULL AND deleted_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "UQ_user_subscriptions_live_renewal"`);
    await queryRunner.query(`DROP INDEX "IDX_user_subscriptions_auto_renew"`);
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" DROP CONSTRAINT "FK_user_subscriptions_renewed_from"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" DROP CONSTRAINT "FK_user_subscriptions_renew_card"`,
    );
    await queryRunner.query(`
      ALTER TABLE "user_subscriptions"
        DROP COLUMN "renewedFromId",
        DROP COLUMN "renewAttempts",
        DROP COLUMN "renewCardId"
    `);
  }
}
