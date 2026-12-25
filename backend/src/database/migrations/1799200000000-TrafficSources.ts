import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Trafik manbalari — kampaniya havolalari va foydalanuvchining manbasi
 * (B10, `commerce-notifications-support.md` §8).
 *
 * Qo'shimcha: `traffic_sources` jadvali va `users.source_code`. Mavjud
 * qatorlarga tegilmaydi — eski foydalanuvchilarda manba `NULL` bo'lib
 * qoladi va adminkada "manbasi yo'q" deb ko'rinadi.
 */
export class TrafficSources1799200000000 implements MigrationInterface {
  name = 'TrafficSources1799200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "traffic_sources" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        "code" character varying(32) NOT NULL,
        "name" character varying(120) NOT NULL,
        "promo_code_id" uuid,
        "note" text,
        "is_active" boolean NOT NULL DEFAULT true,
        CONSTRAINT "PK_traffic_sources" PRIMARY KEY ("id")
      )
    `);

    // Indeks faqat faol qatorlar orasida unikallikni ushlaydi, lekin
    // servis o'chirilgan kampaniyaning kodini ham band deb hisoblaydi
    // (`assertCodeFree`): foydalanuvchida faqat kod yozilgan, eski
    // kodni qayta ishlatish eski tarixni yangi kampaniyaga o'tkazardi.
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_traffic_sources_code"
        ON "traffic_sources" ("code") WHERE "deleted_at" IS NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "source_code" character varying(32)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_users_source_code"
        ON "users" ("source_code") WHERE "source_code" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_users_source_code"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "source_code"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_traffic_sources_code"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "traffic_sources"`);
  }
}
