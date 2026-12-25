import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bob ↔ bet ↔ audio moslik jadvali (content.md §7, BACKEND_API.md §3.19).
 *
 * Yangi jadval — mavjud ma'lumotga tegilmaydi. Kitob o'chsa moslik ham
 * o'chadi (mustaqil umri yo'q).
 */
export class AddBookChapterMap1792600000000 implements MigrationInterface {
  name = 'AddBookChapterMap1792600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "book_chapter_map" (
        "book_id" uuid NOT NULL,
        "rows" jsonb NOT NULL DEFAULT '[]',
        "version" integer NOT NULL DEFAULT 1,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_book_chapter_map_book_id" PRIMARY KEY ("book_id")
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "book_chapter_map"
        ADD CONSTRAINT "FK_book_chapter_map_book" FOREIGN KEY ("book_id")
        REFERENCES "books"("id") ON DELETE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "book_chapter_map"`);
  }
}
