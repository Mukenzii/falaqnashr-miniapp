import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSearchIndexes1786230000000 implements MigrationInterface {
  name = 'AddSearchIndexes1786230000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // pg_trgm kengaytmasini o'rnatamiz (agar yo'q bo'lsa)
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);

    // Qidiruv (ILIKE) tizimi uchun GIN + trgm indekslari (text'ga o'girilgan holatda)
    await queryRunner.query(
      `CREATE INDEX "idx_books_title_trgm" ON "books" USING GIN (CAST("title" AS text) gin_trgm_ops)`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_authors_name_trgm" ON "authors" USING GIN (CAST("name" AS text) gin_trgm_ops)`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_categories_name_trgm" ON "categories" USING GIN (CAST("name" AS text) gin_trgm_ops)`,
    );
    await queryRunner.query(
      `CREATE INDEX "idx_collections_name_trgm" ON "collections" USING GIN (CAST("name" AS text) gin_trgm_ops)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "idx_collections_name_trgm"`);
    await queryRunner.query(`DROP INDEX "idx_categories_name_trgm"`);
    await queryRunner.query(`DROP INDEX "idx_authors_name_trgm"`);
    await queryRunner.query(`DROP INDEX "idx_books_title_trgm"`);
  }
}
