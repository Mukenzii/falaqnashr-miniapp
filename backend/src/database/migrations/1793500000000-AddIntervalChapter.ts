import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qabul qilingan oraliq qaysi bobda o'tgani
 * (BACKEND_API.md §4.3 "Bob tugatish validatsiyasi").
 *
 * Bob tugaganini tasdiqlash uchun o'sha bobda iste'mol qilingan
 * **kontent** miqdori kerak: `chaptersCompleted` faqat maslahat.
 *
 * `content_seconds` devor vaqtidan farq qiladi: 2× tezlikda
 * tinglaganda bir soniyada ikki soniyalik kontent iste'mol
 * qilinadi. Shuning uchun qoplama devor vaqti bilan emas,
 * kontent soniyalari bilan o'lchanadi.
 */
export class AddIntervalChapter1793500000000 implements MigrationInterface {
  name = 'AddIntervalChapter1793500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "activity_intervals" ADD "chapter_index" integer`);
    await queryRunner.query(`ALTER TABLE "activity_intervals" ADD "content_seconds" integer`);
    // Bob qoplami `user_id` bo'yicha filtrlab `chapter_index`
    // bo'yicha guruhlaydi — indeks ustunlari shu tartibda.
    await queryRunner.query(
      `CREATE INDEX "IDX_activity_intervals_user_chapter"
       ON "activity_intervals" ("user_id", "chapter_index")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_activity_intervals_user_chapter"`);
    await queryRunner.query(`ALTER TABLE "activity_intervals" DROP COLUMN "content_seconds"`);
    await queryRunner.query(`ALTER TABLE "activity_intervals" DROP COLUMN "chapter_index"`);
  }
}
