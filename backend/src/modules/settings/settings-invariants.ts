import {
  allowedVarsFor,
  isKnownTemplateCode,
  templatePlaceholders,
} from '@modules/notifications/template-vars';
import { SettingKey } from './settings-registry';
import { REGION_CODE_PATTERN, parseRegions } from './regions';
import { HEARD_FROM_CODE_PATTERN } from './survey';
import { SURVEY_DEFAULT } from './defaults/survey.defaults';

/**
 * Saqlashdagi invariantlar (ADMIN_API.md §1.6, ADMIN_PANEL.md §1 band 10).
 *
 * Backend hujjatning butun sxemasini tekshirmaydi — uning egasi admin panel
 * (D4). Bu yerda faqat **foydalanuvchi yozuvlari tayanadigan** qoidalar
 * tekshiriladi: ilgari saqlangan `code` yo'qolmasin, iqtibos turkumining
 * indeksi o'zgarmasin, havolalar mavjud kodga ishora qilsin.
 */

/** Kalit ichidagi kod ro'yxatlarining joyi (`''` — ildizning o'zi massiv). */
const CODE_LISTS: Partial<Record<SettingKey, readonly string[]>> = {
  earnRules: [''],
  badges: [''],
  giftBoxes: [''],
  reviewTags: [''],
  rewards: ['catalog'],
  avatars: ['avatars', 'frames'],
  quoteCategories: ['categories'],
  // So'rovnoma varianti kodi `users.heard_from` da saqlanadi.
  survey: ['heardFromOptions'],
  // `regions` bu yerda EMAS: umumiy tekshiruv kodlarni xom holda
  // solishtiradi, viloyat kodi esa saqlashda `UZ-SA` ga
  // normallashtiriladi. Natijada `uz-sa` saqlangan bo'lsa, uni
  // tuzatish "kod olib tashlandi" deb xato berardi. Qarang:
  // `checkRegions`.
};

interface ReferenceRule {
  /** Havola qaysi kalitdagi ro'yxatga ishora qiladi (`null` — shu hujjatning o'zi). */
  readonly targetKey: SettingKey | null;
  readonly targetList: string;
  /** Havolalarni hujjatdan yig'ib beradi: `[yo'l, kod]` juftliklari. */
  collect(value: any): Array<[string, string]>;
}

const REFERENCE_RULES: Partial<Record<SettingKey, readonly ReferenceRule[]>> = {
  rewards: [
    {
      targetKey: null,
      targetList: 'catalog',
      collect: (value) => [
        ...fromList(value?.road, 'road', (item) => item?.rewardCode),
        ...fromList(value?.streak, 'streak', (item) => item?.rewardCode),
      ],
    },
    {
      targetKey: 'giftBoxes',
      targetList: '',
      collect: (value) => fromList(value?.catalog, 'catalog', (item) => item?.params?.boxCode),
    },
    {
      targetKey: 'badges',
      targetList: '',
      collect: (value) => fromList(value?.catalog, 'catalog', (item) => item?.params?.badgeCode),
    },
    {
      targetKey: 'avatars',
      targetList: 'frames',
      collect: (value) => fromList(value?.catalog, 'catalog', (item) => item?.params?.frameCode),
    },
    {
      targetKey: 'avatars',
      targetList: 'avatars',
      collect: (value) =>
        asArray(value?.catalog).flatMap((item, index) =>
          asArray(item?.params?.avatarCodes)
            .filter(isNonEmptyString)
            .map((code): [string, string] => [`catalog[${index}].params.avatarCodes`, code]),
        ),
    },
  ],
  giftBoxes: [
    {
      targetKey: 'rewards',
      targetList: 'catalog',
      collect: (value) =>
        asArray(value).flatMap((box, index) =>
          asArray(box?.contents)
            .map((entry) => entry?.rewardCode)
            .filter(isNonEmptyString)
            .map((code): [string, string] => [`[${index}].contents`, code]),
        ),
    },
  ],
  prizes: [
    {
      targetKey: 'badges',
      targetList: '',
      collect: (value) => prizeRewardCodes(value, 'badgeCode'),
    },
    {
      targetKey: 'avatars',
      targetList: 'frames',
      collect: (value) => prizeRewardCodes(value, 'frameId'),
    },
    {
      targetKey: 'rewards',
      targetList: 'catalog',
      collect: (value) => prizeRewardCodes(value, 'rewardCode'),
    },
  ],
  yearlyChallenge: [
    {
      targetKey: 'badges',
      targetList: '',
      collect: (value) =>
        isNonEmptyString(value?.completionBadgeCode)
          ? [['completionBadgeCode', value.completionBadgeCode]]
          : [],
    },
  ],
};

/**
 * `prizes` dagi sovrin havolalari (social.md §5.3).
 *
 * Kod **katalogda bo'lishi shart**: noto'g'ri nishon yoki ramka
 * kodi faqat davr yopilgandan keyin, g'olibga sovrin berish
 * paytida bilinardi — unda allaqachon e'lon qilingan va kech.
 */
function prizeRewardCodes(value: any, field: string): Array<[string, string]> {
  return asArray(value?.tables).flatMap((table, tableIndex) =>
    asArray(table?.tiers).flatMap((tier, tierIndex) =>
      asArray(tier?.rewards)
        .map((reward) => reward?.[field])
        .filter(isNonEmptyString)
        .map((code): [string, string] => [
          `tables[${tableIndex}].tiers[${tierIndex}].rewards`,
          code,
        ]),
    ),
  );
}

/** Havolalarni tekshirish uchun qaysi boshqa kalitlarni o'qish kerak. */
export function relatedKeysFor(key: SettingKey): SettingKey[] {
  const targets = (REFERENCE_RULES[key] ?? [])
    .map((rule) => rule.targetKey)
    .filter((target): target is SettingKey => target !== null);
  return [...new Set(targets)];
}

/**
 * Yangi qiymatni tekshiradi. Bo'sh massiv — hammasi joyida.
 *
 * @param before Hozir saqlangan qiymat (`null` — kalit yangi)
 * @param related Havola qilinadigan kalitlarning joriy qiymatlari; kalit hali
 *   saqlanmagan bo'lsa (`undefined`/`null`) o'sha havolalar tekshirilmaydi —
 *   aks holda tizimni noldan sozlashning iloji bo'lmasdi.
 */
export function validateSetting(
  key: SettingKey,
  before: any,
  after: any,
  related: Partial<Record<SettingKey, any>> = {},
): string[] {
  // `survey` hech saqlanmagan bo'lsa ham ilova standart variantlarni
  // qabul qilib turadi (`parseSurvey` → `SURVEY_DEFAULT`) va javoblar
  // shu kodlar bilan yozilgan bo'lishi mumkin. Birinchi saqlash ularni
  // jimgina o'chirib, javoblarni "yetim" qilib qo'ymasin.
  // (`regions` boshqacha: u `checkRegions` da alohida.)
  const effectiveBefore =
    key === 'survey' && (before === null || before === undefined) ? SURVEY_DEFAULT : before;
  return [
    ...checkCodeLists(key, effectiveBefore, after),
    ...checkQuoteCategoryIndexes(key, before, after),
    ...checkBookFinishedThreshold(key, after),
    ...checkAutoAnnouncePrizes(key, after),
    ...checkRegions(key, before, after),
    ...checkSurvey(key, after),
    ...checkReferences(key, after, related),
    ...checkTemplateVars(key, after),
  ];
}

/**
 * Shablon matnidagi `{x}` lar server to'ldiradigan o'zgaruvchilar
 * bo'lsin (§7.3).
 *
 * Nega: `render` noma'lum kalitni **o'z holicha qoldiradi** — ya'ni
 * admin `{title}` deb yozsa (to'g'risi `{bookTitle}`),
 * foydalanuvchi aynan "{title}" qavslarini ko'radi. Panel
 * ro'yxatni o'zi tekshirmaydi (ataylab: manba serverda), shuning
 * uchun saqlashda shu yerda to'siladi.
 *
 * `NEW_BOOK`, `NEW_AUDIO_EDITION`, `APP_UPDATE` — yuboruvchisi
 * yo'q shablonlar: ularda o'zgaruvchi umuman ishlatilmaydi
 * (`template-vars.ts` dagi izohga qarang).
 */
function checkTemplateVars(key: SettingKey, after: any): string[] {
  if (key !== 'notificationTemplates') return [];

  const templates = Array.isArray(after?.templates) ? after.templates : [];
  const errors: string[] = [];

  for (const template of templates) {
    const code = typeof template?.code === 'string' ? template.code : null;
    if (!code || !isKnownTemplateCode(code)) continue;

    const allowed = new Set(allowedVarsFor(code));
    // `title`/`body`/`eyebrow` dan tashqari `deepLink`, `actions[]`
    // va `meta[]` ham render qilinadi — xato yozilgan
    // `falaq://book/{bookld}` o'lik havola bo'lib ketardi.
    const used = templatePlaceholders(template ?? {});

    const unknown = [...used].filter((name) => !allowed.has(name)).sort();
    if (!unknown.length) continue;

    errors.push(
      allowed.size
        ? `${code}: noma'lum o'zgaruvchi — ${unknown.map((n) => `{${n}}`).join(', ')}. ` +
            `Ruxsat etilganlari: ${[...allowed].map((n) => `{${n}}`).join(', ')}`
        : `${code}: bu shablonda o'zgaruvchi ishlatilmaydi (server uni to'ldirmaydi, ` +
            `matn foydalanuvchiga qavslari bilan ko'rinardi) — ` +
            `${unknown.map((n) => `{${n}}`).join(', ')} olib tashlang`,
    );
  }

  return errors;
}

/** Kodlar unikal bo'lsin va ilgari saqlangani yo'qolmasin. */
function checkCodeLists(key: SettingKey, before: any, after: any): string[] {
  const errors: string[] = [];

  for (const path of CODE_LISTS[key] ?? []) {
    const label = path || key;
    const afterCodes = codesAt(after, path);

    const seen = new Set<string>();
    for (const code of afterCodes) {
      if (seen.has(code)) errors.push(`${label}: "${code}" kodi takrorlangan`);
      seen.add(code);
    }

    for (const code of codesAt(before, path)) {
      if (!seen.has(code)) {
        errors.push(
          `${label}: "${code}" kodi olib tashlangan. Saqlangan kod o'chirilmaydi — ` +
            "foydalanuvchi yozuvlari unga tayanadi; o'rniga isActive: false qo'ying",
        );
      }
    }
  }

  return errors;
}

/**
 * Viloyatlar (Qaror Q6): shakl, takror va o'chirishdan himoya.
 *
 * Umumiy `checkCodeLists` dan **alohida**, chunki u kodlarni xom
 * holda solishtiradi. Viloyat kodi esa saqlashda
 * `trim().toUpperCase()` bilan normallashtiriladi (`parseRegion`),
 * ya'ni `uz-sa` va `UZ-SA` bir xil kod. Xom solishtirish ikkisini
 * turli kod deb bilib, kichik harfli yozuvni tuzatishni
 * "kod olib tashlandi" deb rad etardi — boshi berk ko'cha.
 *
 * Eski ro'yxat `parseRegions(before)` orqali olinadi, xom hujjat
 * orqali emas: sozlama hech saqlanmagan yoki buzuq bo'lsa ilova
 * **standart 14 talikni** ko'rgan va foydalanuvchilar o'sha
 * kodlarni tanlagan bo'lishi mumkin. Xom hujjat bo'sh bo'lgani
 * uchun birinchi saqlash ularni jimgina yo'q qilib yuborardi.
 */
function checkRegions(key: SettingKey, before: any, after: any): string[] {
  if (key !== 'regions') return [];
  if (!Array.isArray(after)) return ["regions: ro'yxat (massiv) bo'lishi kerak"];

  const errors: string[] = [];
  const afterCodes = new Set<string>();

  after.forEach((item, index) => {
    const label = `regions[${index}]`;
    const raw = item?.code;
    const code = typeof raw === 'string' ? raw.trim().toUpperCase() : '';

    if (!REGION_CODE_PATTERN.test(code)) {
      errors.push(`${label}: "code" ISO 3166-2 ko'rinishida bo'lishi kerak (masalan UZ-SA)`);
    } else if (afterCodes.has(code)) {
      errors.push(`${label}: "${code}" kodi takrorlangan`);
    } else {
      afterCodes.add(code);
    }

    const name = item?.name;
    const uz = typeof name === 'string' ? name : name?.uz;
    if (typeof uz !== 'string' || !uz.trim()) {
      errors.push(`${label}: "name.uz" majburiy`);
    }

    // Satr bo'lsa `parseRegion` uni tashlab, indeksga qaytadi —
    // admin qo'ygan tartib jimgina yo'qolardi.
    if (item?.sortOrder !== undefined && typeof item.sortOrder !== 'number') {
      errors.push(`${label}: "sortOrder" son bo'lishi kerak`);
    }

    // `parseRegion` faqat **mantiqiy `false`** ni o'chirilgan deb biladi
    // (`isActive !== false`). `"false"` satri yoki `0` yuborilsa viloyat
    // faol qolaverardi — holbuki o'chirish taqiqlangani uchun admin aynan
    // shu maydon orqali ro'yxatdan chiqaradi, ya'ni xato jimgina ketardi.
    if (item?.isActive !== undefined && typeof item.isActive !== 'boolean') {
      errors.push(`${label}: "isActive" mantiqiy (boolean) bo'lishi kerak`);
    }
  });

  // Himoya faqat **haqiqatan saqlangan** hujjatga nisbatan. Sozlama
  // hech yozilmagan bo'lsa `parseRegions` standart 14 talikni
  // qaytaradi — o'shanda birinchi saqlash 14 ta "kod olib tashlandi"
  // xatosi bilan rad etilardi va panel uni bajara olmasdi (standart
  // ro'yxat hech bir ochiq endpointda ko'rinmaydi).
  const storedCodes = Array.isArray(before) && before.length ? parseRegions(before) : [];

  for (const region of storedCodes) {
    if (afterCodes.has(region.code)) continue;
    errors.push(
      `regions: "${region.code}" kodi olib tashlangan. Saqlangan kod o'chirilmaydi — ` +
        'foydalanuvchi profili va yetkazib berish yozuvlari unga tayanadi; ' +
        "o'rniga isActive: false qo'ying",
    );
  }

  return errors;
}

/**
 * So'rovnoma (B12): variant kodining shakli va nomi.
 *
 * Kod normallashtirilmaydi (`regions` dan farqli) — `parseSurvey`
 * shaklga to'g'ri kelmagan variantni **jimgina tashlab ketadi**,
 * ya'ni admin saqlagan variant ilovada ko'rinmay qolardi. Shuning
 * uchun saqlashda rad etiladi. Takror va o'chirish — `CODE_LISTS`.
 */
function checkSurvey(key: SettingKey, after: any): string[] {
  if (key !== 'survey') return [];
  if (typeof after !== 'object' || after === null) return ["survey: obyekt bo'lishi kerak"];
  if (after.enabled !== undefined && typeof after.enabled !== 'boolean') {
    return ['survey: "enabled" mantiqiy (boolean) bo\'lishi kerak'];
  }
  if (!Array.isArray(after.heardFromOptions)) {
    return ['survey: "heardFromOptions" ro\'yxat (massiv) bo\'lishi kerak'];
  }

  const errors: string[] = [];
  after.heardFromOptions.forEach((item: any, index: number) => {
    const label = `heardFromOptions[${index}]`;
    if (typeof item?.code !== 'string' || !HEARD_FROM_CODE_PATTERN.test(item.code)) {
      errors.push(`${label}: "code" kichik lotin harf, raqam, "_" yoki "-" (2–32 belgi)`);
    }
    const uz = typeof item?.label === 'string' ? item.label : item?.label?.uz;
    if (typeof uz !== 'string' || !uz.trim()) {
      errors.push(`${label}: "label.uz" majburiy`);
    }
    if (item?.sortOrder !== undefined && typeof item.sortOrder !== 'number') {
      errors.push(`${label}: "sortOrder" son bo'lishi kerak`);
    }
    if (item?.isActive !== undefined && typeof item.isActive !== 'boolean') {
      errors.push(`${label}: "isActive" mantiqiy (boolean) bo'lishi kerak`);
    }
  });
  return errors;
}

/** Iqtibos turkumining `index` i ilovada `colorIndex` bo'lib saqlanadi — o'zgarmaydi. */
function checkQuoteCategoryIndexes(key: SettingKey, before: any, after: any): string[] {
  if (key !== 'quoteCategories') return [];

  const errors: string[] = [];
  const afterItems = asArray(after?.categories);

  // `has()` bo'yicha — `get()` ni ishlatsak, kodi hali to'ldirilmagan
  // birinchi qator `undefined` qaytarib, takrorni yashirib yuborardi.
  const usedIndexes = new Map<number, string>();
  for (const item of afterItems) {
    if (typeof item?.index !== 'number') continue;
    if (usedIndexes.has(item.index)) {
      errors.push(
        `categories: ${item.index} indeksi "${usedIndexes.get(item.index)}" va ` +
          `"${describeCode(item?.code)}" da takrorlangan`,
      );
    }
    usedIndexes.set(item.index, describeCode(item?.code));
  }

  const afterByCode = new Map(
    afterItems.filter((item) => isNonEmptyString(item?.code)).map((item) => [item.code, item]),
  );
  for (const item of asArray(before?.categories)) {
    const updated = afterByCode.get(item?.code);
    if (updated && updated.index !== item.index) {
      errors.push(
        `categories: "${item.code}" indeksi ${item.index} dan ${updated.index} ga o'zgartirilgan. ` +
          "Indeks ilovada saqlangan iqtiboslarning rangiga bog'langan — o'zgarmaydi",
      );
    }
  }

  return errors;
}

/**
 * Avtomatik e'lon qilinadigan jadvalda **faqat ramziy** sovrin
 * (social.md §5.4).
 *
 * `requiresReview: false` jadval davr yopilishi bilan operator
 * ishtirokisiz e'lon qilinadi. Do'stlar reytingida esa har
 * guruhning o'z chempioni bor, ya'ni bitta haftada yuzlab
 * g'olib bo'lishi mumkin. Shunday jadvalga obuna yoki jismoniy
 * sovg'a yozib qo'yilsa, nashriyot har hafta yuzlab Gold obuna
 * va pochta jo'natmasini hech kim ko'rmagan holda tarqatardi.
 * Shuning uchun ular saqlash paytida rad etiladi: sovrin
 * jadvalini tuzatish osonroq, berilgan obunani qaytarish esa
 * mumkin emas.
 */
function checkAutoAnnouncePrizes(key: SettingKey, after: any): string[] {
  if (key !== 'prizes') return [];

  const MANUAL_ONLY = new Set(['SUBSCRIPTION_GRANT', 'PHYSICAL_ITEM']);
  const errors: string[] = [];

  for (const [tableIndex, table] of asArray(after?.tables).entries()) {
    // Standart `true` (`parsePrizeRules` bilan bir xil): kalit
    // yo'q bo'lsa jadval ko'rib chiqiladi deb hisoblanadi.
    if (table?.requiresReview !== false) continue;

    for (const [tierIndex, tier] of asArray(table?.tiers).entries()) {
      for (const reward of asArray(tier?.rewards)) {
        if (!MANUAL_ONLY.has(reward?.type)) continue;
        errors.push(
          `tables[${tableIndex}].tiers[${tierIndex}].rewards: "${reward.type}" ` +
            "sovrini avtomatik e'lon qilinadigan jadvalda berilmaydi — " +
            "requiresReview: true qo'ying yoki ramziy sovrin tanlang",
        );
      }
    }
  }

  return errors;
}

/** Kitob tugatildi chegarasi 95% dan past bo'lmasin (Q3). */
function checkBookFinishedThreshold(key: SettingKey, after: any): string[] {
  if (key !== 'earnRules') return [];

  const rule = asArray(after).find((item) => item?.code === 'BOOK_FINISHED');
  const threshold = rule?.params?.thresholdPercent;
  if (threshold === undefined || threshold === null) return [];

  if (typeof threshold !== 'number' || threshold < 95) {
    return [`earnRules: BOOK_FINISHED.params.thresholdPercent 95 dan kam bo'lmasligi kerak`];
  }
  return [];
}

/** Havolalar mavjud kodga ishora qilsin. */
function checkReferences(
  key: SettingKey,
  after: any,
  related: Partial<Record<SettingKey, any>>,
): string[] {
  const errors: string[] = [];

  for (const rule of REFERENCE_RULES[key] ?? []) {
    const target = rule.targetKey === null ? after : related[rule.targetKey];
    // Kalit hali saqlanmagan — tekshirib bo'lmaydi, bloklamaymiz.
    if (rule.targetKey !== null && (target === undefined || target === null)) continue;

    const known = new Set(codesAt(target, rule.targetList));
    const where = rule.targetKey === null ? key : rule.targetKey;

    for (const [path, code] of rule.collect(after)) {
      if (!known.has(code)) {
        errors.push(`${path}: "${code}" kodi ${where} ro'yxatida topilmadi`);
      }
    }
  }

  return errors;
}

// ── Yordamchilar ───────────────────────────────────────────────────

/** Kodi hali kiritilmagan qator xabarda "undefined" bo'lib ko'rinmasin. */
function describeCode(code: any): string {
  return isNonEmptyString(code) ? code : '(kodsiz)';
}

function asArray(value: any): any[] {
  return Array.isArray(value) ? value : [];
}

function isNonEmptyString(value: any): value is string {
  return typeof value === 'string' && value.length > 0;
}

function codesAt(value: any, path: string): string[] {
  const list = path === '' ? value : value?.[path];
  return asArray(list)
    .map((item) => item?.code)
    .filter(isNonEmptyString);
}

function fromList(list: any, label: string, pick: (item: any) => any): Array<[string, string]> {
  return asArray(list)
    .map((item, index): [string, any] => [`${label}[${index}]`, pick(item)])
    .filter((entry): entry is [string, string] => isNonEmptyString(entry[1]));
}
