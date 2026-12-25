import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yil yakunini qayta hisoblash yurishlari (`social.md` §11).
 *
 * Nega jadval kerak: adminka tugmani bosgandan keyin har 3
 * soniyada holatni so'raydi, holat esa jarayon qayta ishga
 * tushsa ham saqlanib qolishi kerak. Xotiradagi o'zgaruvchi
 * yoki navbatdagi ish holati buni bermaydi — BullMQ ishi
 * tugagach yo'qoladi, panel esa "nima bo'ldi" degan savolga
 * javobsiz qolardi.
 *
 * Yil — **birlamchi kalit**: bir yil uchun bir vaqtda bitta
 * yurish.
 */
export class AddWrappedRuns1795700000000 implements MigrationInterface {
  name = 'AddWrappedRuns1795700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "wrapped_runs" (
        "year" integer NOT NULL,
        "state" character varying(16) NOT NULL DEFAULT 'IDLE',
        "last_run_at" TIMESTAMP WITH TIME ZONE,
        "last_run_by" uuid,
        "error" text,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_wrapped_runs" PRIMARY KEY ("year")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "wrapped_runs"`);
  }
}
