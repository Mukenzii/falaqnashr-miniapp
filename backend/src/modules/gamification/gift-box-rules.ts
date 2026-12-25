import { LocalizedText } from '@common/localization';

/** Quti qayerdan kelgani — faqat manba belgisi (gamification-catalog.md §6). */
export type GiftBoxTrigger = 'STREAK_DAYS' | 'LEVEL_UP' | 'MANUAL' | 'CAMPAIGN';

const TRIGGERS: readonly GiftBoxTrigger[] = ['STREAK_DAYS', 'LEVEL_UP', 'MANUAL', 'CAMPAIGN'];

/** Quti ichidagi ehtimollik bandi — **faqat server**. */
export interface GiftBoxContent {
  rewardCode: string;
  weight: number;
}

export interface GiftBoxDef {
  code: string;
  title: LocalizedText;
  eyebrow: LocalizedText | null;
  trigger: GiftBoxTrigger;
  triggerValue: number | null;
  /** Tarkib va og'irliklar ilovaga **hech qachon** yuborilmaydi. */
  contents: GiftBoxContent[];
  openWithinDays: number | null;
  /** `{streakDays}` o'zgaruvchisi bilan; `null` — sovg'aning `subtitle`i. */
  resultMessage: LocalizedText | null;
  iconUrl: string | null;
  isActive: boolean;
  sortOrder: number;
}

/**
 * `giftBoxes` sozlamasini tekshirilgan qoidalarga aylantiradi.
 *
 * Sovg'alardagi kabi band bo'yicha tiklanadi. Tarkibi bo'sh
 * qolgan quti **rad etiladi**: uni ochib bo'lmaydi, ya'ni
 * foydalanuvchida abadiy ochilmaydigan sovg'a qolib ketardi.
 */
export function parseGiftBoxRules(raw: unknown): {
  boxes: Map<string, GiftBoxDef>;
  rejected: number;
} {
  if (!Array.isArray(raw)) {
    return { boxes: new Map(), rejected: raw === undefined || raw === null ? 0 : 1 };
  }

  const boxes = new Map<string, GiftBoxDef>();
  let rejected = 0;

  for (const item of raw) {
    const box = parseBox(item);
    if (!box || boxes.has(box.code)) {
      rejected += 1;
      continue;
    }
    boxes.set(box.code, box);
  }
  return { boxes, rejected };
}

function parseBox(raw: unknown): GiftBoxDef | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const entry = raw as Record<string, any>;
  const code = typeof entry.code === 'string' ? entry.code.trim() : '';
  const title = parseText(entry.title);
  const contents = parseContents(entry.contents, code);

  if (code === '' || code.length > 64 || !title || contents.length === 0) {
    return null;
  }

  const trigger: GiftBoxTrigger = TRIGGERS.includes(entry.trigger) ? entry.trigger : 'MANUAL';
  return {
    code,
    title,
    eyebrow: parseText(entry.eyebrow),
    trigger,
    triggerValue:
      Number.isInteger(entry.triggerValue) && entry.triggerValue >= 1 ? entry.triggerValue : null,
    contents,
    openWithinDays:
      Number.isInteger(entry.openWithinDays) &&
      entry.openWithinDays >= 1 &&
      entry.openWithinDays <= 365
        ? entry.openWithinDays
        : null,
    resultMessage: parseText(entry.resultMessage),
    iconUrl: typeof entry.iconUrl === 'string' && entry.iconUrl !== '' ? entry.iconUrl : null,
    isActive: entry.isActive !== false,
    sortOrder: Number.isInteger(entry.sortOrder) ? entry.sortOrder : 0,
  };
}

/**
 * Tarkib bandlari.
 *
 * Takroriy `rewardCode` tushiriladi — aks holda bir sovg'a
 * og'irligini ikki marta olib, ehtimollik jimgina buzilardi.
 * Quti o'zini o'z ichiga ololmaydi (cheksiz ochilish zanjiri).
 */
function parseContents(raw: unknown, boxCode: string): GiftBoxContent[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const contents: GiftBoxContent[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, any>;
    const rewardCode = typeof entry.rewardCode === 'string' ? entry.rewardCode.trim() : '';
    if (
      rewardCode === '' ||
      rewardCode === boxCode ||
      seen.has(rewardCode) ||
      !Number.isInteger(entry.weight) ||
      entry.weight <= 0
    ) {
      continue;
    }
    seen.add(rewardCode);
    contents.push({ rewardCode, weight: entry.weight });
  }
  return contents;
}

function parseText(raw: unknown): LocalizedText | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const entry = raw as Record<string, unknown>;
  return typeof entry.uz === 'string' && entry.uz !== '' ? (entry as LocalizedText) : null;
}
