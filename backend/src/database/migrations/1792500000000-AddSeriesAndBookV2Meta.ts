import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Turkumlar va kitobning v2 ma'lumotlari (content.md §6, §8).
 *
 * Ikkalasi bitta migratsiyada: `book_v2_meta.series_id` turkumga FK
 * bo'lgani uchun ular alohida qo'yilsa oraliq holatda yarimta sxema
 * qolardi.
 *
 * Mavjud ma'lumotga tegilmaydi: ikkala jadval ham yangi, `books` esa
 * o'zgarmaydi. Saqlanmagan meta — standart qiymat (content.md §6),
 * shuning uchun 19 ta kitob uchun qator yaratilmaydi.
 */
export class AddSeriesAndBookV2Meta1792500000000 implements MigrationInterface {
  name = 'AddSeriesAndBookV2Meta1792500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "series" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        "name" jsonb NOT NULL,
        "description" jsonb,
        "isActive" boolean NOT NULL DEFAULT true,
        CONSTRAINT "PK_series_id" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "book_v2_meta" (
        "book_id" uuid NOT NULL,
        "language" character varying(10) NOT NULL DEFAULT 'uz',
        "publisherLine" jsonb,
        "includedInTiers" jsonb NOT NULL DEFAULT '["SILVER","GOLD"]',
        "ebookStatus" character varying(16) NOT NULL DEFAULT 'AVAILABLE',
        "ebookReadingMinutes" integer,
        "audioStatus" character varying(16) NOT NULL DEFAULT 'AVAILABLE',
        "series_id" uuid,
        "seriesIndex" integer,
        "similarBookIds" jsonb NOT NULL DEFAULT '[]',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_book_v2_meta_book_id" PRIMARY KEY ("book_id")
      )
    `);

    // Kitob o'chsa meta ham o'chadi (mustaqil umri yo'q), turkumni esa
    // kitobi borligida o'chirib bo'lmaydi — admin avval kitoblardan
    // olib tashlashi kerak (409, content.md §8).
    await queryRunner.query(`
      ALTER TABLE "book_v2_meta"
        ADD CONSTRAINT "FK_book_v2_meta_book" FOREIGN KEY ("book_id")
        REFERENCES "books"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "book_v2_meta"
        ADD CONSTRAINT "FK_book_v2_meta_series" FOREIGN KEY ("series_id")
        REFERENCES "series"("id") ON DELETE RESTRICT
    `);

    // Turkumdagi tartib raqami takrorlanmaydi. Partial: turkumsiz
    // kitoblarning `NULL` lari bir-biriga xalaqit bermasin.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_book_v2_meta_series_index"
        ON "book_v2_meta" ("series_id", "seriesIndex")
        WHERE "series_id" IS NOT NULL
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_book_v2_meta_series" ON "book_v2_meta" ("series_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "book_v2_meta"`);
    await queryRunner.query(`DROP TABLE "series"`);
  }
}
