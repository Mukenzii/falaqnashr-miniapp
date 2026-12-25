import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Subscribe API cheklari — saqlangan karta bilan qilingan to'lovlar.
 *
 * Yangi jadval, mavjud ma'lumotga tegilmaydi. `payme_transactions`
 * (Merchant API) dan alohida: ikki protokolning holat raqamlari boshqa
 * ma'noni bildiradi.
 *
 * Ikki butunlik cheklovi:
 * - `receiptId` unikal — bir chek ikki marta yozilmaydi, ya'ni bir
 *   to'lovda buyurtma ikki marta faollashtirilmaydi;
 * - bir buyurtmada bitta **tirik** chek (`state <> 50`) — ikki parallel
 *   so'rov ikki chek yaratib, kartadan ikki marta pul yechmasligi uchun.
 *
 * Karta o'chirilsa `cardId` `NULL` bo'ladi: moliyaviy yozuv kartadan
 * uzoq yashaydi.
 */
export class AddPaymeReceipts1797800000000 implements MigrationInterface {
  name = 'AddPaymeReceipts1797800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Alohida enum turi: `payme_transactions` dagisini qayta ishlatsa,
    // TypeORM metadata'si `payme_receipts_ordertype_enum` ni kutib,
    // har `migration:generate` da farq ko'rsatardi.
    await queryRunner.query(
      `CREATE TYPE "public"."payme_receipts_ordertype_enum" AS ENUM('book', 'subscription')`,
    );
    await queryRunner.query(`
      CREATE TABLE "payme_receipts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        "receiptId" character varying(64) NOT NULL,
        "orderType" "public"."payme_receipts_ordertype_enum" NOT NULL,
        "orderId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        "cardId" uuid,
        "amount" integer NOT NULL,
        "state" integer NOT NULL,
        "payTime" bigint NOT NULL DEFAULT '0',
        "cancelTime" bigint NOT NULL DEFAULT '0',
        "isFulfilled" boolean NOT NULL DEFAULT false,
        "failure" character varying(300),
        CONSTRAINT "PK_payme_receipts_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "payme_receipts"
        ADD CONSTRAINT "FK_payme_receipts_card" FOREIGN KEY ("cardId")
        REFERENCES "payme_cards"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_payme_receipts_receipt" ON "payme_receipts" ("receiptId")`,
    );
    // **Partial unique** — butunlik cheklovi, nafaqat tezlik: bitta
    // buyurtmada bir vaqtda faqat bitta tirik (bekor qilinmagan) chek
    // bo'ladi. Shu cheklov bo'lmasa, ikki parallel so'rov ikki chek
    // yaratib, kartadan **ikki marta** pul yechardi. `50` —
    // `PaymeReceiptState.CANCELLED` (SQL da enum ishlatib bo'lmaydi).
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_payme_receipts_live_order"
        ON "payme_receipts" ("orderType", "orderId")
        WHERE "state" <> 50 AND deleted_at IS NULL
    `);
    // Bekor qilingan cheklar ham qidiriladi (tarix, diagnostika) —
    // partial unique indeks ularni qamramaydi.
    await queryRunner.query(
      `CREATE INDEX "IDX_payme_receipts_order" ON "payme_receipts" ("orderType", "orderId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_payme_receipts_user" ON "payme_receipts" ("userId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "payme_receipts"`);
    await queryRunner.query(`DROP TYPE "public"."payme_receipts_ordertype_enum"`);
  }
}
