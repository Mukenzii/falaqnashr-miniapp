import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAmountToUserSubscription1786217673724 implements MigrationInterface {
  name = 'AddAmountToUserSubscription1786217673724';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user_subscriptions" ADD "amount" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(`
            UPDATE "user_subscriptions"
            SET "amount" = sp."price"
            FROM "subscription_plans" sp
            WHERE "user_subscriptions"."planId" = sp."id"
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user_subscriptions" DROP COLUMN "amount"`);
  }
}
