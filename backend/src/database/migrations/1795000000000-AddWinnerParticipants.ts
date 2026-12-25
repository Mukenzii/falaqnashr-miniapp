import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * G'olib qatoriga **o'z ro'yxatidagi** ishtirokchilar soni.
 *
 * Do'stlar reytingi nisbiy: har foydalanuvchining o'z ro'yxati
 * bor, ya'ni "guruhda nechta odam bor" degan raqam har
 * chempionda boshqacha va davr qatoridagi yagona son bu yerda
 * to'g'ri bo'lmaydi. Sovrin esa bir necha tranzaksiyada
 * beriladi (chempionlar ko'p bo'lishi mumkin), shuning uchun bu
 * raqam xotirada emas, bazada saqlanadi — uzilgan yurish
 * keyingi kecha qolgan joyidan davom etadi.
 *
 * Global davrda `NULL` qoladi: u yerda ishtirokchilar soni
 * butun davr uchun bitta (`leaderboard_periods.participants`).
 */
export class AddWinnerParticipants1795000000000 implements MigrationInterface {
  name = 'AddWinnerParticipants1795000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "leaderboard_winners" ADD "participants" integer`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "leaderboard_winners" DROP COLUMN "participants"`);
  }
}
