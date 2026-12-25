import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Berilgan sovg'alar va sovg'a qutilari (BACKEND_API.md §3.11).
 *
 * `reward_code` / `box_code` FK emas: ta'riflar `settings.rewards`
 * va `settings.giftBoxes` da yashaydi va admin ularni arxivlashi
 * mumkin, berilgan sovg'a esa foydalanuvchida qolishi kerak
 * (gamification-catalog.md §1).
 *
 * `idempotency_key` **qisman** unikal (`WHERE deleted_at IS NULL`):
 * bitta chegara — bitta sovg'a, lekin bekor qilingan sovg'ani
 * qayta berish mumkin bo'lib qoladi. Takror berishdan himoya
 * bazada, chunki heartbeat parallel kelishi mumkin (ledgerdagi
 * naqsh).
 */
export class AddUserRewards1793900000000 implements MigrationInterface {
  name = 'AddUserRewards1793900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "user_rewards" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        "user_id" uuid NOT NULL,
        "reward_code" character varying(64) NOT NULL,
        "type" character varying(32) NOT NULL,
        "status" character varying(32) NOT NULL DEFAULT 'READY',
        "source" character varying(16) NOT NULL DEFAULT 'ROAD',
        "idempotency_key" character varying(200) NOT NULL,
        "count" integer,
        "activate_before" TIMESTAMP WITH TIME ZONE,
        "activated_at" TIMESTAMP WITH TIME ZONE,
        "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
        CONSTRAINT "PK_user_rewards" PRIMARY KEY ("id"),
        CONSTRAINT "FK_user_rewards_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_user_rewards_user_status" ON "user_rewards" ("user_id", "status")`,
    );
    // **Qisman** unikal: o'chirilgan qatorlar hisobga olinmaydi.
    // To'liq unikal bo'lsa, bekor qilingan (soft-delete) sovg'ani
    // qayta berish `INSERT` ni yiqitar, TypeORM esa o'sha qatorni
    // `find` da ko'rmagani uchun sabab ham ko'rinmasdi.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_rewards_key" ON "user_rewards" ("idempotency_key")
         WHERE deleted_at IS NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE "user_gifts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        "user_id" uuid NOT NULL,
        "box_code" character varying(64) NOT NULL,
        "source" character varying(16) NOT NULL DEFAULT 'STREAK',
        "idempotency_key" character varying(200) NOT NULL,
        "opened_at" TIMESTAMP WITH TIME ZONE,
        "opened_reward_code" character varying(64),
        CONSTRAINT "PK_user_gifts" PRIMARY KEY ("id"),
        CONSTRAINT "FK_user_gifts_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "idx_user_gifts_user_opened" ON "user_gifts" ("user_id", "opened_at")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_user_gifts_key" ON "user_gifts" ("idempotency_key")
         WHERE deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "user_gifts"`);
    await queryRunner.query(`DROP TABLE "user_rewards"`);
  }
}
