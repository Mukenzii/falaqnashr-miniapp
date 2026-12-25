import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yetkazib berish navbati (social.md §9).
 *
 * `user_rewards` ustunlari emas, **alohida jadval**: inventar
 * holati foydalanuvchiga ko'rinadi, bu yerdagi holatlar esa
 * operator ishining bosqichlari.
 */
export class AddFulfillments1794800000000 implements MigrationInterface {
  name = 'AddFulfillments1794800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "fulfillments" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "reward_id" uuid,
        "user_id" uuid NOT NULL,
        "kind" character varying(16) NOT NULL,
        "source" character varying(16) NOT NULL,
        "source_label" character varying(200) NOT NULL,
        "item_title" jsonb NOT NULL,
        "quantity" integer NOT NULL DEFAULT 1,
        "reward_type" character varying(32) NOT NULL,
        "requires_address" boolean NOT NULL DEFAULT true,
        "status" character varying(24) NOT NULL DEFAULT 'PENDING_FULFILLMENT',
        "shipping" jsonb,
        "tracking_number" character varying(64),
        "carrier" character varying(120),
        "operator_note" text,
        "failure_reason" text,
        "claim_deadline" TIMESTAMP WITH TIME ZONE,
        "history" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_fulfillments" PRIMARY KEY ("id"),
        CONSTRAINT "FK_fulfillments_reward" FOREIGN KEY ("reward_id")
          REFERENCES "user_rewards"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_fulfillments_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    // Bir sovg'a — bitta navbat yozuvi.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_fulfillments_reward" ON "fulfillments" ("reward_id")
        WHERE reward_id IS NOT NULL
    `);
    // Navbat FIFO o'qiladi, filtr esa holat bo'yicha (§9.3).
    await queryRunner.query(`
      CREATE INDEX "IDX_fulfillments_status_created" ON "fulfillments" ("status", "created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "fulfillments"`);
  }
}
