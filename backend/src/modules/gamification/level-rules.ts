import { LocalizedText } from '@common/localization';

/** Daraja ochadigan narsa turi (gamification-catalog.md §3). */
export type LevelUnlockType = 'AVATAR' | 'FRAME' | 'GIFT_BOX' | 'BADGE' | 'FEATURE';

const UNLOCK_TYPES: readonly LevelUnlockType[] = [
  'AVATAR',
  'FRAME',
  'GIFT_BOX',
  'BADGE',
  'FEATURE',
];

export interface LevelUnlock {
  type: LevelUnlockType;
  /** Katalogdagi kod; `null` — faqat LevelUp matni. */
  refId: string | null;
  title: LocalizedText;
}

/** `levels` sozlamasining bir bandi (BACKEND_API.md §3.6). */
export interface LevelRule {
  number: number;
  code: string;
  name: LocalizedText;
  minAcorns: number;
  iconUrl: string | null;
  color: string | null;
  unlockDescription: LocalizedText | null;
  unlocks: LevelUnlock[];
}

/**
 * Q1 bo'yicha yakuniy chegaralar (0 · 300 · 1 500 · 3 000 · 15 000).
 *
 * Zaxira sozlama yozilmaganda ham profil va yutuqlar ekrani
 * ishlashi uchun kerak: daraja kartasi `GET /me/gamification`
 * javobining majburiy qismi.
 */
export const DEFAULT_LEVELS: readonly LevelRule[] = [
  { number: 1, code: 'HAVASKOR', name: { uz: 'Havaskor' }, minAcorns: 0 },
  { number: 2, code: 'KITOBXON', name: { uz: 'Kitobxon' }, minAcorns: 300 },
  { number: 3, code: 'BILIMDON', name: { uz: 'Bilimdon' }, minAcorns: 1500 },
  { number: 4, code: 'DONISHMAND', name: { uz: 'Donishmand' }, minAcorns: 3000 },
  { number: 5, code: 'ALLOMA', name: { uz: 'Alloma' }, minAcorns: 15000 },
].map((level) => ({ ...level, iconUrl: null, color: null, unlockDescription: null, unlocks: [] }));

/**
 * `levels` sozlamasini tekshirilgan narvonga aylantiradi.
 *
 * Boshqa sozlamalardan farqli — bu yerda **maydon bo'yicha**
 * tiklash yo'q: narvonning bir pog'onasini tashlab yuborish
 * foydalanuvchini jimgina boshqa darajaga ko'chirardi (3-daraja
 * yo'qolsa 1 500 yong'oqli odam 2-darajada qolardi). Shuning uchun
 * narvon **butunlay** qabul qilinadi yoki butunlay rad etiladi.
 */
export function parseLevelRules(raw: unknown): { levels: readonly LevelRule[]; broken: boolean } {
  if (raw === undefined || raw === null) {
    return { levels: DEFAULT_LEVELS, broken: false };
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    return { levels: DEFAULT_LEVELS, broken: true };
  }

  const levels: LevelRule[] = [];
  for (let index = 0; index < raw.length; index += 1) {
    const level = parseLevel(raw[index]);
    // Tartib va o'suvchanlik: `number` massiv o'rniga teng,
    // `minAcorns` qat'iy o'suvchi, birinchisi 0.
    if (
      !level ||
      level.number !== index + 1 ||
      (index === 0 ? level.minAcorns !== 0 : level.minAcorns <= levels[index - 1].minAcorns)
    ) {
      return { levels: DEFAULT_LEVELS, broken: true };
    }
    levels.push(level);
  }
  return { levels, broken: false };
}

function parseLevel(raw: unknown): LevelRule | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const entry = raw as Record<string, any>;
  const name = parseText(entry.name);
  if (
    !Number.isInteger(entry.number) ||
    typeof entry.code !== 'string' ||
    entry.code.trim() === '' ||
    !name ||
    !Number.isInteger(entry.minAcorns) ||
    entry.minAcorns < 0
  ) {
    return null;
  }
  return {
    number: entry.number,
    code: entry.code,
    name,
    minAcorns: entry.minAcorns,
    iconUrl: typeof entry.iconUrl === 'string' ? entry.iconUrl : null,
    color: typeof entry.color === 'string' ? entry.color : null,
    unlockDescription: parseText(entry.unlockDescription),
    unlocks: parseUnlocks(entry.unlocks),
  };
}

function parseText(raw: unknown): LocalizedText | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const entry = raw as Record<string, unknown>;
  // `uz` majburiy (atoqli nom) — qolgan tillar ixtiyoriy.
  return typeof entry.uz === 'string' && entry.uz !== '' ? (entry as LocalizedText) : null;
}

function parseUnlocks(raw: unknown): LevelUnlock[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const unlocks: LevelUnlock[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, any>;
    const title = parseText(entry.title);
    if (!UNLOCK_TYPES.includes(entry.type) || !title) continue;
    unlocks.push({
      type: entry.type,
      refId: typeof entry.refId === 'string' && entry.refId !== '' ? entry.refId : null,
      title,
    });
  }
  return unlocks;
}

/** Keyingi daraja — faqat ilovaga ko'rinadigan maydonlar. */
export interface NextLevelView {
  number: number;
  code: string;
  name: LocalizedText;
  minAcorns: number;
}

/** Daraja kartasi (§3.2 `level`). */
export interface LevelView {
  number: number;
  code: string;
  name: LocalizedText;
  minAcorns: number;
  nextLevel: NextLevelView | null;
  /** Keyingi darajaga qolgan yong'oq; oxirgi darajada `null`. */
  acornsToNext: number | null;
  /** `0..1` — ilovadagi "1 240 / 1 500" chizig'i. */
  progress: number;
}

/**
 * Berilgan pog'onani narvondan topadi.
 *
 * Kalit — **kod**, raqam emas. `number` massivdagi o'rni
 * (`parseLevelRules` uni shunday majburlaydi), ya'ni admin
 * o'rtadagi pog'onani o'chirsa yuqoridagilarning hammasi
 * qayta raqamlanadi. Raqam saqlansa, "2-darajali" foydalanuvchi
 * bitta sozlama tahriridan keyin jimgina boshqa pog'onaga —
 * chegarasini kesib o'tmagan holda — ko'chib o'tardi.
 *
 * Kod narvondan yo'qolsa (admin pog'onani butunlay olib
 * tashlagan) pol **yo'q**: daraja yong'oq bo'yicha hisoblanadi.
 * Mavjud bo'lmagan pog'onani saqlab turishdan ko'ra haqiqiy
 * yig'indiga qaytish xavfsizroq.
 */
export function grantedLevel(levels: readonly LevelRule[], code: string | null): LevelRule | null {
  return code === null ? null : (levels.find((level) => level.code === code) ?? null);
}

/**
 * Daraja kartasini yig'adi (§3.6).
 *
 * `grantedCode` — foydalanuvchiga **berilgan** pog'ona kodi
 * (`user_gamification.levelCode`). U hisoblangandan yuqori
 * bo'lishi mumkin: daraja hech qachon o'z-o'zidan pasaymaydi,
 * ya'ni admin chegarani ko'tarsa ham olingan daraja qoladi.
 * Hisoblangan qiymat esa berilgandan yuqori bo'lishi mumkin —
 * chegara endigina kesib o'tilgan, lekin `checkLevelUp` hali
 * ishlamagan (u heartbeat'da).
 *
 * `progress` — `acornsTotal / nextLevel.minAcorns`, ya'ni ilovada
 * ko'rinadigan "1 240 / 1 500" kasri (dizayndagi `0.83`), joriy
 * daraja ichidagi ulush emas.
 */
export function resolveLevel(
  acornsTotal: number,
  levels: readonly LevelRule[],
  grantedCode: string | null = null,
): LevelView {
  // Narvon `parseLevelRules` dan keladi, ya'ni bo'sh emas va
  // birinchi pog'onasi 0 — har qanday yig'indi uchun daraja bor.
  let index = 0;
  for (let i = 1; i < levels.length; i += 1) {
    if (levels[i].minAcorns <= acornsTotal) index = i;
  }

  // Pol chegara bo'yicha solishtiriladi, raqam bo'yicha emas:
  // narvon tahrir qilinganda ham ma'no saqlanadi.
  const granted = grantedLevel(levels, grantedCode);
  if (granted && granted.minAcorns > levels[index].minAcorns) {
    index = levels.indexOf(granted);
  }

  const current = levels[index];
  const next = levels[index + 1];
  const { number, code, name, minAcorns } = current;

  if (!next) {
    return { number, code, name, minAcorns, nextLevel: null, acornsToNext: null, progress: 1 };
  }
  return {
    number,
    code,
    name,
    minAcorns,
    nextLevel: {
      number: next.number,
      code: next.code,
      name: next.name,
      minAcorns: next.minAcorns,
    },
    acornsToNext: Math.max(0, next.minAcorns - acornsTotal),
    progress: clampShare(acornsTotal / next.minAcorns),
  };
}

/** `0..1`, ikki kasr xonasi — javobda `0.7833333333` ko'rinmasin. */
function clampShare(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(Math.min(1, value) * 100) / 100;
}

/**
 * Yig'indi bo'yicha eng yuqori **ishlab olingan** pog'ona.
 *
 * Manfiy yig'indida ham birinchi pog'ona qaytadi (admin manfiy
 * tuzatish kiritishi mumkin): `resolveLevel` ham shunday qiladi,
 * ikkisi bir xil javob berishi kerak. `null` — faqat narvon bo'sh
 * bo'lsa, u esa `parseLevelRules` dan keyin bo'lmaydi.
 */
export function earnedLevel(acornsTotal: number, levels: readonly LevelRule[]): LevelRule | null {
  let earned: LevelRule | null = levels.length ? levels[0] : null;
  for (const level of levels) {
    if (level.minAcorns <= acornsTotal) earned = level;
  }
  return earned;
}

/** `checkLevelUp` uchun natija: nimani nishonlash va nimani yozish. */
export interface LevelProgress {
  /** Yangi ochilgan pog'onalar — har biri uchun alohida bayram. */
  crossed: LevelRule[];
  /** Yozilishi kerak bo'lgan pog'ona; `null` — o'zgarish yo'q. */
  granted: LevelRule | null;
}

/**
 * Daraja o'sishini hisoblaydi (§3.6).
 *
 * Solishtirish **chegara bo'yicha**, raqam bo'yicha emas: narvon
 * tahrir qilinsa raqamlar siljiydi, chegara esa pog'onaning
 * ma'nosi.
 *
 * Berilgan kod narvonda topilmasa (admin pog'onani o'chirgan) yoki
 * umuman yo'q bo'lsa (yangi foydalanuvchi), pol — hozirgi yig'indi
 * bo'yicha **ishlab olingan** pog'ona. Nol pol olinsa, allaqachon
 * egallab turilgan pog'onalar "yangi ochildi" deb bayram qilinar,
 * ya'ni daraja pasayishi ham bayramga aylanib ketardi.
 */
export function levelProgress(
  grantedCode: string | null,
  acornsTotal: number,
  levels: readonly LevelRule[],
): LevelProgress {
  const earned = earnedLevel(acornsTotal, levels);
  const held = grantedLevel(levels, grantedCode);
  // Noma'lum kod — jim tiklanish: hozirgi yig'indiga mos pog'ona
  // egallab turilgan deb hisoblanadi.
  const floor = held ?? earned;

  const crossed = earned
    ? levels.filter(
        (level) =>
          level.minAcorns > (floor?.minAcorns ?? -1) && level.minAcorns <= earned.minAcorns,
      )
    : [];

  const top = crossed.length ? crossed[crossed.length - 1] : floor;
  // Pol o'zgarmagan bo'lsa yozishning hojati yo'q.
  return { crossed, granted: top && top.code !== grantedCode ? top : null };
}
