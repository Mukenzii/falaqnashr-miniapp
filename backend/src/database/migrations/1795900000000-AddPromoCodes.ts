import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Promokodlar va foydalanishlar (`commerce-notifications-support.md` §7).
 *
 * `promo_redemptions` hozir **bo'sh turadi**: to'lov oqimi promokod
 * yubormaydi (ilovada maydon yo'q). Jadval shu bosqichda yaratiladi,
 * chunki `maxPerUser` va `maxRedemptions` tekshiruvlari aynan shu
 * yozuvlar bo'yicha ishlaydi — keyin qo'shish validatsiyani ham
 * qaytadan yozishni talab qilardi.
 *
 * `redemptionsCount`/`totalDiscountAmount` **ustun sifatida yo'q**:
 * ular `promo_redemptions` dan hisoblanadi. Saqlanganda parallel
 * ikki to'lov bir xil eski qiymatni o'qib, bittasini yo'qotardi.
 */
export class AddPromoCodes1795900000000 implements MigrationInterface {
  name = 'AddPromoCodes1795900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "promo_codes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" character varying(20) NOT NULL,
        "type" character varying(16) NOT NULL,
        "value" integer NOT NULL,
        "applies_to" character varying(16) NOT NULL,
        "plan_ids" jsonb NOT NULL DEFAULT '[]',
        "tier_codes" jsonb NOT NULL DEFAULT '[]',
        "valid_from" TIMESTAMP WITH TIME ZONE,
        "valid_until" TIMESTAMP WITH TIME ZONE,
        "max_redemptions" integer,
        "max_per_user" integer,
        "first_purchase_only" boolean NOT NULL DEFAULT false,
        "owner_user_id" uuid,
        "source" character varying(16) NOT NULL DEFAULT 'MANUAL',
        "note" character varying(300),
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_promo_codes" PRIMARY KEY ("id")
      )
    `);

    // Partial: soft-delete qilingan kod qiymatini qayta ishlatish
    // mumkin (loyihadagi naqsh — `users.phone`, `books.slug`).
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_promo_codes_code" ON "promo_codes" ("code")
       WHERE deleted_at IS NULL`,
    );
    // Adminka ro'yxati: eng yangisi birinchi.
    await queryRunner.query(
      `CREATE INDEX "IDX_promo_codes_created" ON "promo_codes" ("created_at")`,
    );
    // Shaxsiy kodlar (sovg'a/sovrin) — kam, qisman indeks yetarli.
    await queryRunner.query(
      `CREATE INDEX "IDX_promo_codes_owner" ON "promo_codes" ("owner_user_id")
       WHERE owner_user_id IS NOT NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE "promo_redemptions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "promo_code_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "kind" character varying(16) NOT NULL,
        "target_id" uuid,
        "order_amount" integer NOT NULL,
        "discount_amount" integer NOT NULL,
        "final_amount" integer NOT NULL,
        "status" character varying(16) NOT NULL DEFAULT 'PENDING',
        "payment_id" character varying(64),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_promo_redemptions" PRIMARY KEY ("id")
      )
    `);

    // Kod bo'yicha tarix (§7.4) va `maxPerUser` tekshiruvi.
    await queryRunner.query(
      `CREATE INDEX "IDX_promo_redemptions_promo" ON "promo_redemptions" ("promo_code_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_promo_redemptions_user" ON "promo_redemptions" ("promo_code_id", "user_id")`,
    );
    await queryRunner.query(`
      ALTER TABLE "promo_redemptions"
        ADD CONSTRAINT "FK_promo_redemptions_promo" FOREIGN KEY ("promo_code_id")
        REFERENCES "promo_codes"("id") ON DELETE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "promo_redemptions"`);
    await queryRunner.query(`DROP TABLE "promo_codes"`);
  }
}
