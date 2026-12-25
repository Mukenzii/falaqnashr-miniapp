import { MigrationInterface, QueryRunner } from 'typeorm';

import { LEVEL_UNLOCKS_WITHOUT_REF_IDS as LEVEL_UNLOCKS } from '../level-unlocks.data';

/**
 * Daraja ochilishlari va avatar qulflari (D9-3, mobil feedback §2.1).
 *
 * Ikki kamchilik birga tuzatiladi:
 *
 * 1. **`KITOBXON` va `BOGBON` boshidan ochiq edi** (`DEFAULT`/1),
 *    holbuki dizayn, mukofotlar yo'li ("Kitobxon avatarlari — 2 ta
 *    yangi maskot avatari", 300 yong'oq) va ilovadagi daraja oynasi
 *    ("OCHILDI: 2 ta yangi maskot avatari") — uchalasi ularni
 *    2-darajada ochilishini va'da qiladi. Natijada 300 yong'oqda
 *    hech narsa ochilmasdi: va'da bor, mukofot yo'q.
 * 2. **`levels[].unlocks` hamma darajada bo'sh edi**, ya'ni daraja
 *    oynasidagi "OCHILDI" ro'yxati va `LEVEL_UP.payload.unlocks[]`
 *    bo'sh chiqardi.
 *
 * ## Guard nega **tor**
 *
 * Birinchi variantda butun hujjat solishtirilardi
 * (`WHERE value = $old`). Bu amalda tuzatishni **jimgina tushirib
 * qoldirardi**: `avatars` dagi har element `imageUrl: null` bilan
 * keladi va admin rasmlarni o'zi yuklaydi, ya'ni qator deyarli
 * hech qachon "pristine" bo'lib qolmaydi. Bundan yomoni, ikki
 * kalit mustaqil edi — `levels` qo'llanib, `avatars` tushib
 * qolsa, daraja ekrani hammaga ochiq avatarni "mukofot" deb
 * ko'rsatardi, ya'ni D9-3 ning o'zi "tuzatilgan" bo'lib ketardi.
 *
 * Shuning uchun guard faqat **o'zgaradigan maydonga** qo'yiladi
 * (`1796400000000-UpdateRewardRulesText.ts` naqshi):
 *
 * — avatar: `unlockType`/`unlockLevel` faqat hamon `DEFAULT`/1
 *   bo'lsa almashadi;
 * — daraja: `unlocks` faqat hamon bo'sh bo'lsa to'ldiriladi;
 * — ramka nomi: yetishmayotgan tillar **qo'shiladi**, mavjud
 *   qiymat ustun (`$new || mavjud`).
 *
 * Shu bilan adminning rasm yuklashi, nom tahriri va qo'lda
 * qo'ygan boshqa qulfi saqlanadi, tuzatish esa baribir yetadi.
 *
 * `jsonb_agg` da `WITH ORDINALITY` + `ORDER BY` **shart**: massiv
 * tartibi ma'noli (`sortOrder` emas, ro'yxatdagi o'rin ham
 * ishlatiladi) va agregat tartibni kafolatlamaydi.
 *
 * `configVersion` **oshiriladi** (faqat biror narsa o'zgarganda):
 * `app-config` ning `ETag` i shu hisoblagichdan quriladi, aks
 * holda keshlab olgan ilova `304` olib yangi ro'yxatni hech qachon
 * ko'rmasdi.
 */
export class LevelUnlocks1797100000000 implements MigrationInterface {
  name = 'LevelUnlocks1797100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    let changed = 0;
    changed += await lockAvatarsToLevel(queryRunner, LEVEL_2_AVATARS, 2);
    changed += await fillFrameNames(queryRunner, FRAME_NAMES);
    changed += await fillLevelUnlocks(queryRunner, LEVEL_UNLOCKS);
    if (changed > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Teskari yo'l: faqat biz qo'ygan qiymat turgan bo'lsa qaytariladi.
    let changed = 0;
    changed += await unlockAvatarsToDefault(queryRunner, LEVEL_2_AVATARS, 2);
    changed += await clearLevelUnlocks(queryRunner, LEVEL_UNLOCKS);
    // Ramka nomlari qoldiriladi: tarjima qo'shish zarar qilmaydi va
    // uni olib tashlash adminning keyingi tahririni ham o'chirardi.
    if (changed > 0) {
      await bumpConfigVersion(queryRunner);
    }
  }
}

/** `UPDATE` natijasidan o'zgargan qatorlar soni. */
function rowCount(result: unknown): number {
  // TypeORM `UPDATE` uchun `[rows, affected]` qaytaradi.
  return Array.isArray(result) && typeof result[1] === 'number' ? result[1] : 0;
}

/** Berilgan avatarlarni `LEVEL`/`level` ga o'tkazadi (hamon `DEFAULT`/1 bo'lsa). */
async function lockAvatarsToLevel(
  queryRunner: QueryRunner,
  codes: readonly string[],
  level: number,
): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{avatars}', (
              SELECT jsonb_agg(
                       CASE
                         WHEN a->>'code' = ANY($1::text[])
                              AND a->>'unlockType' = 'DEFAULT'
                              AND a->>'unlockLevel' = '1'
                         THEN a || jsonb_build_object('unlockType', 'LEVEL', 'unlockLevel', $2::int)
                         ELSE a
                       END
                       ORDER BY ord)
                FROM jsonb_array_elements(value->'avatars') WITH ORDINALITY AS e(a, ord)
            ))
      WHERE key = 'avatars'
        AND jsonb_typeof(value->'avatars') = 'array'
        AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(value->'avatars') a
               WHERE a->>'code' = ANY($1::text[])
                 AND a->>'unlockType' = 'DEFAULT'
                 AND a->>'unlockLevel' = '1'
            )`,
    [codes, level],
  );
  return rowCount(result);
}

/** Teskarisi: `LEVEL`/`level` dan `DEFAULT`/1 ga. */
async function unlockAvatarsToDefault(
  queryRunner: QueryRunner,
  codes: readonly string[],
  level: number,
): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{avatars}', (
              SELECT jsonb_agg(
                       CASE
                         WHEN a->>'code' = ANY($1::text[])
                              AND a->>'unlockType' = 'LEVEL'
                              AND (a->>'unlockLevel')::int = $2::int
                         THEN a || jsonb_build_object('unlockType', 'DEFAULT', 'unlockLevel', 1)
                         ELSE a
                       END
                       ORDER BY ord)
                FROM jsonb_array_elements(value->'avatars') WITH ORDINALITY AS e(a, ord)
            ))
      WHERE key = 'avatars'
        AND jsonb_typeof(value->'avatars') = 'array'`,
    [codes, level],
  );
  return rowCount(result);
}

/**
 * Ramka nomlariga yetishmayotgan tillarni qo'shadi.
 *
 * `$1::jsonb -> code` **avval**, mavjud nom **keyin**: `||` da
 * o'ngdagi kalitlar ustun turadi, ya'ni adminning tahriri
 * saqlanadi va faqat yo'q tillar to'ladi.
 */
async function fillFrameNames(
  queryRunner: QueryRunner,
  names: Record<string, Record<string, string>>,
): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = jsonb_set(value, '{frames}', (
              SELECT jsonb_agg(
                       CASE
                         WHEN $1::jsonb ? (f->>'code')
                         THEN jsonb_set(f, '{name}',
                                ($1::jsonb -> (f->>'code')) || (f->'name'))
                         ELSE f
                       END
                       ORDER BY ord)
                FROM jsonb_array_elements(value->'frames') WITH ORDINALITY AS e(f, ord)
            ))
      WHERE key = 'avatars'
        AND jsonb_typeof(value->'frames') = 'array'`,
    [JSON.stringify(names)],
  );
  return rowCount(result);
}

/** `unlocks` ni to'ldiradi — faqat hamon bo'sh bo'lgan darajalarda. */
async function fillLevelUnlocks(
  queryRunner: QueryRunner,
  unlocks: Record<string, unknown>,
): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = (
              SELECT jsonb_agg(
                       CASE
                         WHEN l->'unlocks' = '[]'::jsonb
                              AND $1::jsonb ? (l->>'number')
                         THEN jsonb_set(l, '{unlocks}', $1::jsonb -> (l->>'number'))
                         ELSE l
                       END
                       ORDER BY ord)
                FROM jsonb_array_elements(value) WITH ORDINALITY AS e(l, ord)
            )
      WHERE key = 'levels'
        AND jsonb_typeof(value) = 'array'
        AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(value) l
               WHERE l->'unlocks' = '[]'::jsonb AND $1::jsonb ? (l->>'number')
            )`,
    [JSON.stringify(unlocks)],
  );
  return rowCount(result);
}

/** Teskarisi: faqat biz yozgan qiymat turgan darajalarda bo'shatadi. */
async function clearLevelUnlocks(
  queryRunner: QueryRunner,
  unlocks: Record<string, unknown>,
): Promise<number> {
  const result = await queryRunner.query(
    `UPDATE settings
        SET value = (
              SELECT jsonb_agg(
                       CASE
                         WHEN $1::jsonb ? (l->>'number')
                              AND l->'unlocks' = ($1::jsonb -> (l->>'number'))
                         THEN jsonb_set(l, '{unlocks}', '[]'::jsonb)
                         ELSE l
                       END
                       ORDER BY ord)
                FROM jsonb_array_elements(value) WITH ORDINALITY AS e(l, ord)
            )
      WHERE key = 'levels' AND jsonb_typeof(value) = 'array'`,
    [JSON.stringify(unlocks)],
  );
  return rowCount(result);
}

/**
 * `app-config` ning `ETag` i faqat shu hisoblagichdan quriladi
 * (`W/"cfg-N"`), shuning uchun ommaviy kalit o'zgarsa oshiriladi.
 */
async function bumpConfigVersion(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(
    `INSERT INTO app_config_version (id, version) VALUES (1::smallint, 1)
     ON CONFLICT (id) DO UPDATE
       SET version = app_config_version.version + 1, updated_at = now()`,
  );
}

/** 2-darajada ochiladigan avatarlar (D9-3). */
const LEVEL_2_AVATARS = ['KITOBXON', 'BOGBON'] as const;

/** Ramka nomlariga qo'shiladigan tillar (uz bor, qolgani yo'q edi). */
const FRAME_NAMES: Record<string, Record<string, string>> = {
  FRAME_GOLD: {
    'uz-Cyrl': 'Олтин рамка',
    ru: 'Золотая рамка',
    en: 'Golden frame',
  },
  FRAME_TOP10: {
    'uz-Cyrl': '«Top 10» рамкаси',
    ru: 'Рамка «Top 10»',
    en: '"Top 10" frame',
  },
  FRAME_ALLOMA_2026: {
    'uz-Cyrl': '«Alloma 2026» рамкаси',
    ru: 'Рамка «Alloma 2026»',
    en: '"Alloma 2026" frame',
  },
};

/** Daraja → ochiladigan narsalar (avatar/ramka katalogidan hosila). */
