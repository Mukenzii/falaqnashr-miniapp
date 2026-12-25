import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bannerning v2 ma'lumotlari (content.md §5).
 *
 * Yangi jadval — mavjud bannerlarga tegilmaydi. Saqlanmagan meta
 * standart qiymat sifatida o'qiladi (v1 xulqi), shuning uchun mavjud
 * bannerlar uchun qator yaratilmaydi.
 */
export class AddBannerV2Meta1792700000000 implements MigrationInterface {
  name = 'AddBannerV2Meta1792700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "banner_v2_meta" (
        "banner_id" uuid NOT NULL,
        "variant" character varying(16) NOT NULL DEFAULT 'IMAGE',
        "eyebrow" jsonb,
        "ctaLabel" jsonb,
        "backgroundColor" character varying(7),
        "audience" character varying(16) NOT NULL DEFAULT 'ALL',
        "targetType" character varying(24),
        "target_plan_id" uuid,
        "autoTitle" boolean NOT NULL DEFAULT false,
        "titleTemplate" jsonb,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_banner_v2_meta_banner_id" PRIMARY KEY ("banner_id")
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "banner_v2_meta"
        ADD CONSTRAINT "FK_banner_v2_meta_banner" FOREIGN KEY ("banner_id")
        REFERENCES "banners"("id") ON DELETE CASCADE
    `);

    // Tarif soft-delete qilinadi, ya'ni bu FK amalda kamdan-kam
    // ishlaydi; baribir qo'yiladi — qator haqiqatan o'chirilsa,
    // banner mavjud bo'lmagan tarifga ishora qilib qolmasin.
    await queryRunner.query(`
      ALTER TABLE "banner_v2_meta"
        ADD CONSTRAINT "FK_banner_v2_meta_plan" FOREIGN KEY ("target_plan_id")
        REFERENCES "subscription_plans"("id") ON DELETE SET NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "banner_v2_meta"`);
  }
}
