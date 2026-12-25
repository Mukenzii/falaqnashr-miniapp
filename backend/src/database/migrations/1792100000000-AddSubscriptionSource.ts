import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `user_subscriptions.source` — obuna qanday paydo bo'lgani (§3.31).
 *
 * Mavjud yozuvlar default `PAYMENT` oladi, admin sovg'alari esa `REWARD` ga
 * o'tkaziladi: ular `grantSubscription` da `txnId = 'admin_grant'` bilan
 * yoziladi, shuning uchun ularni ishonchli ajratish mumkin.
 *
 * Kirish huquqiga ta'sir qilmaydi — ustun faqat ko'rsatish uchun.
 *
 * Yo'l-yo'lakay `payme_transactions` ga `(userId, state)` indeksi: tiklash
 * (`POST /subscriptions/restore`) foydalanuvchining bajarilgan
 * tranzaksiyalarini aynan shu ikki ustun bo'yicha izlaydi.
 */
export class AddSubscriptionSource1792100000000 implements MigrationInterface {
  name = 'AddSubscriptionSource1792100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."user_subscriptions_source_enum" AS ENUM('PAYMENT', 'REWARD', 'PRIZE', 'TRIAL')`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" ADD "source" "public"."user_subscriptions_source_enum" NOT NULL DEFAULT 'PAYMENT'`,
    );
    await queryRunner.query(
      `UPDATE "user_subscriptions" SET "source" = 'REWARD' WHERE "txnId" = 'admin_grant'`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_payme_transactions_user_state" ON "payme_transactions" ("userId", "state")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_payme_transactions_user_state"`);
    await queryRunner.query(`ALTER TABLE "user_subscriptions" DROP COLUMN "source"`);
    await queryRunner.query(`DROP TYPE "public"."user_subscriptions_source_enum"`);
  }
}
