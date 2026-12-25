import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Muallifni kuzatish (BACKEND_API.md §3.23).
 *
 * Yangi jadval — mavjud ma'lumotga tegilmaydi. Foydalanuvchi yoki
 * muallif o'chsa, kuzatuv yozuvi ham o'chadi (mustaqil umri yo'q).
 */
export class AddAuthorFollows1792800000000 implements MigrationInterface {
  name = 'AddAuthorFollows1792800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "author_follows" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "author_id" uuid NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_author_follows_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "author_follows"
        ADD CONSTRAINT "FK_author_follows_user" FOREIGN KEY ("user_id")
        REFERENCES "users"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "author_follows"
        ADD CONSTRAINT "FK_author_follows_author" FOREIGN KEY ("author_id")
        REFERENCES "authors"("id") ON DELETE CASCADE
    `);
    // Bitta foydalanuvchi muallifni ikki marta kuzata olmaydi — ikki
    // marta bosilgan tugma sanoqni ikki baravar oshirib yubormasin.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_author_follows_user_author"
        ON "author_follows" ("user_id", "author_id")
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_author_follows_author" ON "author_follows" ("author_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "author_follows"`);
  }
}
