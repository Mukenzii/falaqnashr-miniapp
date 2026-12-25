import { GiftBoxContent } from './gift-box-rules';

/**
 * Og'irlik bo'yicha tasodifiy tanlov (Q9).
 *
 * `random` — `[0, 1)` oralig'idagi son; testda qat'iy qiymat
 * berish uchun parametr sifatida olinadi, ish vaqtida
 * `Math.random`.
 *
 * Ro'yxat bo'sh bo'lsa `null`: chaqiruvchi buni `409` ga
 * aylantiradi — qutida beriladigan narsa qolmagan.
 */
export function pickWeighted(
  contents: readonly GiftBoxContent[],
  random: () => number = Math.random,
): GiftBoxContent | null {
  const total = contents.reduce((sum, item) => sum + item.weight, 0);
  if (total <= 0) {
    return null;
  }

  // `[0, total)` dan kesma tanlanadi: har bandning ulushi
  // `weight / total`.
  let point = random() * total;
  for (const item of contents) {
    point -= item.weight;
    if (point < 0) {
      return item;
    }
  }
  // Suzuvchi nuqta xatosi tufayli halqa tugab qolsa — oxirgisi.
  return contents[contents.length - 1];
}

/** Quti tarkibidan berib bo'lmaydigan bandlarni chiqaradi. */
export interface PoolFilter {
  /** Sovg'a katalogda bor va arxivlanmagan. */
  isAvailable: (rewardCode: string) => boolean;
  /** Zaxirasi tugamagan (`stockLimit`). */
  hasStock: (rewardCode: string) => boolean;
}

/**
 * Ochish uchun yaroqli tarkib (§6).
 *
 * Arxivlangan va zaxirasi tugagan sovg'alar chiqariladi. Hammasi
 * chiqarilsa bo'sh massiv — quti ochilmaydi va admin signal
 * oladi.
 */
export function availableContents(
  contents: readonly GiftBoxContent[],
  filter: PoolFilter,
): GiftBoxContent[] {
  return contents.filter(
    (item) => filter.isAvailable(item.rewardCode) && filter.hasStock(item.rewardCode),
  );
}
