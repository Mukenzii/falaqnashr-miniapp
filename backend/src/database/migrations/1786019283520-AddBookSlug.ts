import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBookSlug1786019283520 implements MigrationInterface {
  name = 'AddBookSlug1786019283520';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "books" ADD "slug" character varying`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_4dc5a40933419641440fbd95e8" ON "books" ("slug") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_4dc5a40933419641440fbd95e8"`);
    await queryRunner.query(`ALTER TABLE "books" DROP COLUMN "slug"`);
  }
}
