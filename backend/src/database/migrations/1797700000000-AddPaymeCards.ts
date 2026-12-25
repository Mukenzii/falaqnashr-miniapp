import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Saqlangan Payme kartalari (Subscribe API) — ilova ichida to'lov va
 * avtomatik yangilash uchun.
 *
 * Yangi jadval, mavjud ma'lumotga tegilmaydi. Karta raqami (PAN) bu yerda
 * **yo'q**: faqat shifrlangan token, maskalangan raqam va muddat.
 * Foydalanuvchi o'chsa kartalari ham o'chadi (mustaqil umri yo'q).
 *
 * Ikki **partial unique** indeks butunlik uchun (nafaqat tezlik) — ular
 * entity metadata'sida ham e'lon qilingan, aks holda `DB_SYNCHRONIZE=true`
 * ularni tushirib yuborardi:
 * - bitta foydalanuvchida bir token ikki marta turmaydi;
 * - bitta foydalanuvchida bir vaqtda faqat bitta standart karta bo'ladi —
 *   aks holda avto-yangilash qaysi kartadan yechishini bilmasdi.
 * Ikkisi ham `deleted_at IS NULL` sharti bilan: o'chirilgan karta yo'lni
 * band qilmasligi kerak.
 */
export class AddPaymeCards1797700000000 implements MigrationInterface {
  name = 'AddPaymeCards1797700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "payme_cards" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        "userId" uuid NOT NULL,
        "encryptedToken" text NOT NULL,
        "tokenFingerprint" character varying(64) NOT NULL,
        "maskedNumber" character varying(32) NOT NULL,
        "expire" character varying(8) NOT NULL,
        "isRecurrent" boolean NOT NULL DEFAULT true,
        "isDefault" boolean NOT NULL DEFAULT false,
        "lastUsedAt" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_payme_cards_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "payme_cards"
        ADD CONSTRAINT "FK_payme_cards_user" FOREIGN KEY ("userId")
        REFERENCES "users"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`CREATE INDEX "IDX_payme_cards_user" ON "payme_cards" ("userId")`);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_payme_cards_token"
        ON "payme_cards" ("userId", "tokenFingerprint")
        WHERE deleted_at IS NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_payme_cards_default"
        ON "payme_cards" ("userId")
        WHERE "isDefault" = true AND deleted_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "payme_cards"`);
  }
}
