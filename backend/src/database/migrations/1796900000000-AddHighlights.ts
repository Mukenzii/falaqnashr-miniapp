import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `highlights` jadvali — iqtiboslar serverga sinxron
 * (BACKEND_API.md §3.26, mobil feedback #11).
 *
 * Ilgari iqtiboslar **faqat qurilmada** (Hive) edi, shuning uchun
 * `HIGHLIGHT` yong'oq qoidasi va `QUOTE_LOVER` nishoni e'lon
 * qilingan bo'lsa ham hech qachon ishlamasdi.
 *
 * `clientId` bo'yicha qisman unikal indeks `deleted_at` ni
 * **tekshirmaydi** (xatcho'plardan farqli): o'chirilgan iqtibos
 * o'sha `clientId` bilan qayta yuborilsa, ikkinchi nusxa emas
 * **tiklash** bo'lishi kerak — aks holda ilova oflayn navbatini
 * qayta yuborganda bir iqtibos ikki marta ko'rinardi.
 *
 * Nashrga (`editionId`) FK qo'yilmaydi: nashr arxivlanib
 * o'chirilsa ham iqtibos foydalanuvchining o'z yozuvi bo'lib
 * qolishi kerak.
 *
 * `clientCreatedAt` — iqtibos **foydalanuvchi uchun** qachon
 * yaratilgani (oflaynda bir hafta oldin bo'lishi mumkin).
 * `NOT NULL DEFAULT now()`: ro'yxat tartibi shu ustun bo'yicha va
 * nullable bo'lsa tartib ko'rinadigan sana bilan ajralib ketardi.
 */
export class AddHighlights1796900000000 implements MigrationInterface {
  name = 'AddHighlights1796900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "highlights" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        "userId" uuid NOT NULL,
        "bookId" uuid NOT NULL,
        "editionId" uuid,
        "clientId" character varying(64),
        "categoryCode" character varying(32) NOT NULL,
        "text" text NOT NULL,
        "note" text,
        "locator" jsonb NOT NULL,
        "clientCreatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_highlights" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `ALTER TABLE "highlights" ADD CONSTRAINT "FK_highlights_user"
         FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "highlights" ADD CONSTRAINT "FK_highlights_book"
         FOREIGN KEY ("bookId") REFERENCES "books"("id") ON DELETE CASCADE`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_highlights_user_book"
         ON "highlights" ("userId", "bookId")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_highlights_user_client"
         ON "highlights" ("userId", "clientId") WHERE "clientId" IS NOT NULL`,
    );
    // "Shu vaqtdan keyin o'zgarganlar" sinxron so'rovi uchun
    // (`?updatedSince=`) — o'chirilganlarni ham qamraydi.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_highlights_user_updated"
         ON "highlights" ("userId", "updated_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "highlights"`);
  }
}
