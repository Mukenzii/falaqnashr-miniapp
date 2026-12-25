import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qidiruv so'rovlari jurnali (content.md §10).
 *
 * Yangi jadval — mavjud ma'lumotga tegilmaydi. `user_id` ga FK
 * **ataylab qo'yilmagan**: foydalanuvchi hisobini o'chirganda jurnal
 * agregatlari buzilmasligi kerak, ayni paytda qator shaxsni
 * aniqlamaydigan holga keladi (id qoladi, lekin hech qayerda
 * ko'rsatilmaydi va bog'lanmaydi).
 */
export class AddSearchQueries1792900000000 implements MigrationInterface {
  name = 'AddSearchQueries1792900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "search_queries" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "query" character varying(200) NOT NULL,
        "result_count" integer NOT NULL,
        "user_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_search_queries_id" PRIMARY KEY ("id")
      )
    `);
    // Hisobot doim davr bo'yicha filtrlab, so'rov bo'yicha guruhlaydi.
    await queryRunner.query(
      `CREATE INDEX "IDX_search_queries_created_at" ON "search_queries" ("created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_search_queries_query" ON "search_queries" ("query")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "search_queries"`);
  }
}
