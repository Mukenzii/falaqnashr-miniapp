/**
 * `levels[].unlocks` xaritalari — `1797100000000` va `1797200000000`
 * migratsiyalari ishlatadi.
 *
 * Nega migratsiya faylida emas: TypeORM migratsiya fayllaridagi
 * **har bir eksportni** migratsiya klassi deb oladi va
 * `migration:run` "Migration class name should have a JavaScript
 * timestamp appended" bilan yiqiladi. Shuning uchun ikki migratsiya
 * bo'lishadigan ma'lumot glob (`src/database/migrations/*.ts`)
 * tashqarisida turadi — bu bir vaqtning o'zida nusxani ham
 * yo'q qiladi.
 *
 * Bu qiymatlar **muzlatilgan**: defaults o'zgarsa ham migratsiya
 * bir xil ishlashi kerak. Defaults bilan tengligini
 * `src/modules/settings/defaults/level-unlocks-migration.spec.ts`
 * ushlab turadi.
 */

/** `1797100000000` yozgan holat — `refId` siz. */
export const LEVEL_UNLOCKS_WITHOUT_REF_IDS: Record<string, unknown> = {
  '2': [
    {
      type: 'AVATAR',
      refId: null,
      title: {
        uz: '2 ta yangi maskot avatari',
        'uz-Cyrl': '2 та янги маскот аватари',
        ru: '2 новых аватара-маскота',
        en: '2 new mascot avatars',
      },
    },
  ],
  '3': [
    {
      type: 'AVATAR',
      refId: null,
      title: {
        uz: '2 ta yangi maskot avatari',
        'uz-Cyrl': '2 та янги маскот аватари',
        ru: '2 новых аватара-маскота',
        en: '2 new mascot avatars',
      },
    },
    {
      type: 'FRAME',
      refId: null,
      title: {
        uz: 'Oltin ramka',
        'uz-Cyrl': 'Олтин рамка',
        ru: 'Золотая рамка',
        en: 'Golden frame',
      },
    },
  ],
  '4': [
    {
      type: 'AVATAR',
      refId: null,
      title: {
        uz: '2 ta yangi maskot avatari',
        'uz-Cyrl': '2 та янги маскот аватари',
        ru: '2 новых аватара-маскота',
        en: '2 new mascot avatars',
      },
    },
  ],
  '5': [
    {
      type: 'AVATAR',
      refId: null,
      title: {
        uz: '1 ta yangi maskot avatari',
        'uz-Cyrl': '1 та янги маскот аватари',
        ru: '1 новый аватар-маскот',
        en: '1 new mascot avatar',
      },
    },
  ],
};

/** Hozirgi defaults (`refId` bilan). */
export const LEVEL_UNLOCKS_WITH_REF_IDS: Record<string, unknown> = {
  '2': [
    {
      refId: null,
      type: 'AVATAR',
      title: {
        uz: '2 ta yangi maskot avatari',
        'uz-Cyrl': '2 та янги маскот аватари',
        ru: '2 новых аватара-маскота',
        en: '2 new mascot avatars',
      },
    },
  ],
  '3': [
    {
      refId: null,
      type: 'AVATAR',
      title: {
        uz: '2 ta yangi maskot avatari',
        'uz-Cyrl': '2 та янги маскот аватари',
        ru: '2 новых аватара-маскота',
        en: '2 new mascot avatars',
      },
    },
    {
      type: 'FRAME',
      refId: 'FRAME_GOLD',
      title: {
        uz: 'Oltin ramka',
        'uz-Cyrl': 'Олтин рамка',
        ru: 'Золотая рамка',
        en: 'Golden frame',
      },
    },
  ],
  '4': [
    {
      refId: null,
      type: 'AVATAR',
      title: {
        uz: '2 ta yangi maskot avatari',
        'uz-Cyrl': '2 та янги маскот аватари',
        ru: '2 новых аватара-маскота',
        en: '2 new mascot avatars',
      },
    },
  ],
  '5': [
    {
      refId: null,
      type: 'AVATAR',
      title: {
        uz: '1 ta yangi maskot avatari',
        'uz-Cyrl': '1 та янги маскот аватари',
        ru: '1 новый аватар-маскот',
        en: '1 new mascot avatar',
      },
    },
  ],
};

/**
 * Faqat **haqiqatan farq qiladigan** darajalarni qoldiradi.
 *
 * Nega kerak: ikki xaritada ko'p daraja bir xil (ularda ramka yo'q).
 * To'liq xarita bilan guard o'sha darajalarni ham ushlab,
 * migratsiya hech narsa o'zgartirmaganda ham `configVersion` ni
 * oshirardi — mobil bekorga butun konfigni qayta yuklardi.
 */
export function changedLevels(): {
  from: Record<string, unknown>;
  to: Record<string, unknown>;
} {
  const from: Record<string, unknown> = {};
  const to: Record<string, unknown> = {};

  for (const [level, before] of Object.entries(LEVEL_UNLOCKS_WITHOUT_REF_IDS)) {
    const after = LEVEL_UNLOCKS_WITH_REF_IDS[level];
    if (canonical(before) === canonical(after)) continue;
    from[level] = before;
    to[level] = after;
  }

  return { from, to };
}

/**
 * Kalit tartibiga sezgir bo'lmagan JSON ko'rinishi.
 *
 * Nega: ikki xarita turli joyda yozilgan, ya'ni `{type, refId}` va
 * `{refId, type}` tartibi farq qiladi. Oddiy `JSON.stringify` bilan
 * taqqoslaganda **aslida bir xil** darajalar ham "o'zgargan" deb
 * chiqib, migratsiya bekorga `configVersion` ni oshirardi.
 * Postgres `jsonb` tartibni normallashtiradi, bu funksiya esa
 * TypeScript tarafida shu xulqni takrorlaydi.
 */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;

  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, inner]) => `${JSON.stringify(key)}:${canonical(inner)}`);

    return `{${entries.join(',')}}`;
  }

  return JSON.stringify(value) ?? 'null';
}
