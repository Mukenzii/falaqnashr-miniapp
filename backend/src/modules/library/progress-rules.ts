import { Injectable, Logger } from '@nestjs/common';
import { SettingsService } from '@modules/settings/settings.service';

/**
 * Kitob "tugatildi" deb hisoblanadigan standart foiz. Audio oxirida
 * (titrlar/sukunat) aniq 100% bo'lmasligi mumkin — shuning uchun 95.
 * Haqiqiy qiymat `earnRules` dagi `BOOK_FINISHED` qoidasidan, bu esa u
 * saqlanmagan paytdagi zaxira (§3.20).
 */
export const DEFAULT_COMPLETION_PERCENT = 95;

/**
 * Qurilma soati serverdan shuncha daqiqa oldinda bo'lsa, uning vaqti qabul
 * qilinmaydi. Standart `antiCheat.maxClientClockSkewMin` bilan bir xil.
 */
export const DEFAULT_MAX_CLOCK_SKEW_MIN = 5;

/**
 * Sozlamalar keshi muddati. Progress yozuvi — ilovadagi eng tez-tez
 * chaqiriladigan endpoint (har o'quvchi, har qurilma, har format uchun
 * davriy), shuning uchun har yozuvda sozlama jadvaliga borish so'rovlar
 * sonini ikki baravar oshirardi. Bu qiymatlar yilda bir-ikki marta
 * o'zgaradi, 60 soniyalik kechikish esa sezilmaydi.
 */
const CACHE_TTL_MS = 60_000;

interface CachedValue {
  value: number;
  expiresAt: number;
}

/**
 * Progress yozuvi uchun sozlamalardan o'qiladigan chegaralar.
 *
 * Alohida klass, chunki ikkala qiymat ham adminkadan boshqariladi va
 * ularni `LibraryService` ichida qo'lda o'qish mantiqni chalkashtirardi.
 * Sozlama noto'g'ri bo'lsa standart qiymat ishlatiladi: `finishedAt`
 * tozalanmaydigan maydon, shuning uchun uni buzuq konfiguratsiya tufayli
 * xato qo'yib yuborish mumkin emas.
 */
@Injectable()
export class ProgressRules {
  private readonly logger = new Logger(ProgressRules.name);
  private readonly cache = new Map<string, CachedValue>();

  constructor(private readonly settings: SettingsService) {}

  /** Kitob tugatilgan deb hisoblanadigan foiz. */
  completionPercent(): Promise<number> {
    return this.cached('earnRules', DEFAULT_COMPLETION_PERCENT, 1, 100, (raw) =>
      findRuleParam(raw, 'BOOK_FINISHED', 'thresholdPercent'),
    );
  }

  /** Qurilma vaqti uchun ruxsat etilgan maksimal oldinga ketish (daqiqa). */
  maxClockSkewMinutes(): Promise<number> {
    return this.cached(
      'antiCheat',
      DEFAULT_MAX_CLOCK_SKEW_MIN,
      0,
      60,
      (raw) => (raw as Record<string, unknown> | null)?.maxClientClockSkewMin,
    );
  }

  /** Keshdan o'qiydi, muddati o'tgan bo'lsa sozlamadan yangilaydi. */
  private async cached(
    key: string,
    fallback: number,
    min: number,
    max: number,
    extract: (raw: unknown) => unknown,
  ): Promise<number> {
    const hit = this.cache.get(key);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.value;
    }
    const value = this.validate(
      extract(await this.settings.get(key as never)),
      fallback,
      min,
      max,
      key,
    );
    this.cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
    return value;
  }

  /**
   * Sozlamadagi qiymatni tekshiradi. Yaroqsiz bo'lsa standartga qaytadi va
   * ogohlantiradi — jim qolsa, noto'g'ri sozlama sezilmay ishlab ketardi.
   */
  private validate(raw: unknown, fallback: number, min: number, max: number, name: string): number {
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < min || raw > max) {
      if (raw !== undefined && raw !== null) {
        this.logger.warn(`Sozlamadagi ${name} yaroqsiz (${String(raw)}) — ${fallback} olinadi`);
      }
      return fallback;
    }
    return raw;
  }
}

/**
 * `earnRules` — **massiv**, map emas (D1, BACKEND_API.md §Qarorlar).
 * Hujjatdagi `earnRules[BOOK_FINISHED].params.x` yozuvi "massivdagi
 * `code = BOOK_FINISHED` elementi" degani. Xavfsizlik uchun map shakli ham
 * qabul qilinadi — adminka xato shaklda yuborsa chegarani jimgina
 * yo'qotmaylik.
 */
function findRuleParam(raw: unknown, code: string, param: string): unknown {
  if (Array.isArray(raw)) {
    const rule = raw.find((item) => (item as { code?: string } | null)?.code === code);
    return (rule as { params?: Record<string, unknown> } | undefined)?.params?.[param];
  }
  const asMap = raw as Record<string, { params?: Record<string, unknown> }> | null;
  return asMap?.[code]?.params?.[param];
}
