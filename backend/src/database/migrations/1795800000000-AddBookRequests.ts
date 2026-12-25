import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kitob so'rovlari va ularning guruhlari (`moderation.md` §5).
 *
 * Guruh — normallashtirilgan kalit bo'yicha **unique**: bir
 * kitobning turli yozilishlari ("Binafsha shu'lasi",
 * "binafsha shulasi", kirillcha) bitta ish bo'lib ko'rinishi
 * kerak, aks holda operator o'nlab bir xil qatorni ko'rardi.
 *
 * `book_request_aliases` — birlashtirishdan keyin: manba
 * guruhning kaliti asosiy guruhga ishora qilib qoladi, shunda
 * kelgusi so'rovlar ham o'sha yerga tushadi va birlashtirish
 * qayta-qayta takrorlanmaydi.
 */
export class AddBookRequests1795800000000 implements MigrationInterface {
  name = 'AddBookRequests1795800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "book_request_groups" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "key" character varying(200) NOT NULL,
        "query" character varying(200) NOT NULL,
        "request_count" integer NOT NULL DEFAULT 0,
        "first_requested_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "last_requested_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "status" character varying(16) NOT NULL DEFAULT 'OPEN',
        "book_id" uuid,
        "note" text,
        "notified_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_book_request_groups" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_book_request_groups_key" UNIQUE ("key"),
        CONSTRAINT "FK_book_request_groups_book" FOREIGN KEY ("book_id")
          REFERENCES "books"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_book_request_groups_status" ON "book_request_groups"
         ("status", "request_count")`,
    );

    await queryRunner.query(`
      CREATE TABLE "book_requests" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "group_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "query" character varying(200) NOT NULL,
        "note" text,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_book_requests" PRIMARY KEY ("id"),
        CONSTRAINT "FK_book_requests_group" FOREIGN KEY ("group_id")
          REFERENCES "book_request_groups"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_book_requests_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_book_requests_group" ON "book_requests" ("group_id", "created_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE "book_request_aliases" (
        "key" character varying(200) NOT NULL,
        "group_id" uuid NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_book_request_aliases" PRIMARY KEY ("key"),
        CONSTRAINT "FK_book_request_aliases_group" FOREIGN KEY ("group_id")
          REFERENCES "book_request_groups"("id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "book_request_aliases"`);
    await queryRunner.query(`DROP TABLE "book_requests"`);
    await queryRunner.query(`DROP TABLE "book_request_groups"`);
  }
}
