import { MigrationInterface, QueryRunner } from 'typeorm';
import { REVIEW_SETTINGS_DEFAULT } from '@modules/settings/defaults/reviews.defaults';

/**
 * Mavjud `reviewSettings` qatoriga `requireCompletion` ni qo'shadi.
 *
 * Standart qiymat kodga yozilgani **yetarli emas**: `seed:settings`
 * `ON CONFLICT (key) DO NOTHING` bilan ishlaydi, ya'ni allaqachon
 * mavjud qatorga tegmaydi, runtime esa defaultlar bilan merge
 * qilmaydi — `app-config.service` faqat bazadagi hujjatni o'qiydi.
 *
 * Usiz nima bo'lardi: server tomonida shart o'chiq (servis yo'q
 * qiymatni standart `false` deb oladi), lekin `GET /app-config`
 * javobida `reviews.requireCompletion` **kaliti umuman bo'lmasdi**.
 * O'zgarishning maqsadi esa aynan shu — ilova bayroqqa qarab
 * baholash tugmasini yashirsin. Admin panel formasi ham saqlangan
 * qiymatdan quriladi, ya'ni toggle ko'rinmas va shartni yoqish
 * uchun xom JSON tahrirlash kerak bo'lardi.
 *
 * Guard `NOT value ? 'requireCompletion'`: kalit allaqachon bo'lsa
 * (admin qo'lda yozgan) tegilmaydi, ya'ni migratsiya idempotent.
 * `app_config_version` faqat qator o'zgarganda ko'tariladi —
 * ilovalarni bekorga konfig qayta yuklashga majburlamaymiz.
 */
export class ReviewRequireCompletion1798600000000 implements MigrationInterface {
  name = 'ReviewRequireCompletion1798600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const result = await queryRunner.query(
      `UPDATE settings
          SET value = value || jsonb_build_object('requireCompletion', $1::boolean)
        WHERE key = 'reviewSettings'
          AND jsonb_typeof(value) = 'object'
          AND NOT (value ? 'requireCompletion')`,
      [REVIEW_SETTINGS_DEFAULT.requireCompletion],
    );
    if (affected(result) > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const result = await queryRunner.query(
      `UPDATE settings
          SET value = value - 'requireCompletion'
        WHERE key = 'reviewSettings'
          AND value ? 'requireCompletion'`,
    );
    if (affected(result) > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }
}

function affected(result: unknown): number {
  return Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 0;
}

async function bumpConfigVersion(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(
    `INSERT INTO app_config_version (id, version) VALUES (1::smallint, 1)
     ON CONFLICT (id) DO UPDATE
       SET version = app_config_version.version + 1, updated_at = now()`,
  );
}
