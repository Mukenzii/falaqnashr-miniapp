import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yong'oq ledgeri va foydalanuvchining gamifikatsiya holati
 * (BACKEND_API.md §3.5, §4.5).
 *
 * Ikkala jadval ham yangi — mavjud ma'lumotga tegilmaydi.
 * `user_gamification` qatori birinchi yong'oq berilganda yaratiladi,
 * shuning uchun 6500 foydalanuvchi uchun oldindan qator to'ldirilmaydi.
 */
export class AddAcornLedger1793000000000 implements MigrationInterface {
  name = 'AddAcornLedger1793000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "user_gamification" (
        "user_id" uuid NOT NULL,
        "acorns_total" integer NOT NULL DEFAULT 0,
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_user_gamification_user_id" PRIMARY KEY ("user_id")
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "user_gamification"
        ADD CONSTRAINT "FK_user_gamification_user" FOREIGN KEY ("user_id")
        REFERENCES "users"("id") ON DELETE CASCADE
    `);

    await queryRunner.query(`
      CREATE TABLE "acorn_ledger" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "code" character varying(32) NOT NULL,
        "amount" integer NOT NULL,
        "idempotency_key" character varying(200) NOT NULL,
        "day_key" date NOT NULL,
        "counts_for_leaderboard" boolean NOT NULL DEFAULT true,
        "session_id" uuid,
        "reverses_id" uuid,
        "meta" jsonb,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_acorn_ledger_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "acorn_ledger"
        ADD CONSTRAINT "FK_acorn_ledger_user" FOREIGN KEY ("user_id")
        REFERENCES "users"("id") ON DELETE CASCADE
    `);
    // Teskari yozuv asl yozuvga ishora qiladi — asl yozuv hech
    // qachon o'chirilmasligi kerak, shuning uchun RESTRICT.
    await queryRunner.query(`
      ALTER TABLE "acorn_ledger"
        ADD CONSTRAINT "FK_acorn_ledger_reverses" FOREIGN KEY ("reverses_id")
        REFERENCES "acorn_ledger"("id") ON DELETE RESTRICT
    `);

    // Idempotentlik kafolati **bazada**: ikki parallel heartbeat bir
    // xil kalit bilan kelsa, ikkinchisi shu yerda to'xtaydi.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_acorn_ledger_idempotency_key"
        ON "acorn_ledger" ("idempotency_key")
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_acorn_ledger_user_created" ON "acorn_ledger" ("user_id", "created_at")`,
    );
    // Kunlik chegaralarni tekshirish shu indeks bo'yicha boradi.
    await queryRunner.query(
      `CREATE INDEX "IDX_acorn_ledger_user_code_day" ON "acorn_ledger" ("user_id", "code", "day_key")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_acorn_ledger_session" ON "acorn_ledger" ("session_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "acorn_ledger"`);
    await queryRunner.query(`DROP TABLE "user_gamification"`);
  }
}
