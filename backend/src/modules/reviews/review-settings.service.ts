import { Injectable, Logger } from '@nestjs/common';
import { SettingsService } from '@modules/settings/settings.service';
import { AcornCode } from '@modules/gamification/acorn-code.enum';
import { EarnRule } from '@modules/gamification/earn-rules';
import { GamificationSettingsService } from '@modules/gamification/gamification-settings.service';
import { REVIEW_SETTINGS_DEFAULT } from '@modules/settings/defaults/reviews.defaults';
import {
  DEFAULT_REVIEW_MODERATION,
  ReviewModerationRules,
  parseReviewModeration,
} from './review-moderation';

/** Kesh muddati (ms) — boshqa sozlama servislari bilan bir xil. */
const CACHE_TTL_MS = 60_000;

/**
 * Sozlama **umuman o'qilmaganda** ishlatiladigan rejim.
 *
 * Standart (`DEFAULT_REVIEW_MODERATION`) emas: u "sozlama yo'q"
 * holati uchun, bu esa "rejim noma'lum" holati uchun.
 */
const UNKNOWN_MODE_FALLBACK: ReviewModerationRules = Object.freeze({
  ...DEFAULT_REVIEW_MODERATION,
  mode: 'PRE' as const,
});

/**
 * Sharh sozlamalari: `reviewModeration` (§7.3).
 *
 * +15 yong'oq miqdori va eng kam matn uzunligi bu yerda
 * takrorlanmaydi — yagona manba `earnRules[REVIEW]`.
 */
@Injectable()
export class ReviewSettingsService {
  private readonly logger = new Logger(ReviewSettingsService.name);
  private cache?: { parsed: ReviewModerationRules; expiresAt: number };
  private completionCache?: { required: boolean; expiresAt: number };

  constructor(
    private readonly settings: SettingsService,
    private readonly gamification: GamificationSettingsService,
  ) {}

  async getModeration(): Promise<ReviewModerationRules> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return this.cache.parsed;
    }

    let parsed = DEFAULT_REVIEW_MODERATION;
    try {
      parsed = parseReviewModeration(await this.settings.get('reviewModeration'));
    } catch (error) {
      // O'qish xatosi sharh yozishni to'xtatmasin. Avval
      // **oxirgi muvaffaqiyatli o'qilgan** qiymat ishlatiladi
      // (muddati o'tgan bo'lsa ham) — bir lahzalik xato rejimni
      // almashtirib qo'ymasligi uchun.
      //
      // Hech qachon o'qilmagan bo'lsa (sovuq kesh, ishga
      // tushishdan keyingi birinchi so'rov) — `PRE`, standart
      // `POST` emas. "O'qiy olmadim" bilan "sozlama yo'q" bir
      // narsa emas: ikkinchisida standart `POST` ataylab
      // tanlangan, birinchisida esa rejim **noma'lum**. Noma'lum
      // holatda yashirish arzonroq — yashirilgan sharh admin
      // panelida ko'rinib turadi va tasdiqlanadi, chiqib ketgan
      // sharhni esa qaytarib bo'lmaydi. Bundan tashqari
      // `recalculate` ko'rinadigan holatlar ro'yxatidan
      // `books.avgRating`/`reviewCount` ustunlarini **bazaga
      // yozadi**, ya'ni noto'g'ri rejimda hisoblangan qiymat
      // kesh tiklangandan keyin ham qolib ketardi.
      this.logger.error("Sharh moderatsiyasi sozlamasi o'qilmadi.", error as Error);
      return this.cache?.parsed ?? UNKNOWN_MODE_FALLBACK;
    }

    this.cache = { parsed, expiresAt: Date.now() + CACHE_TTL_MS };
    return parsed;
  }

  /**
   * Sharh qoldirishdan oldin kitobni tugatish shartmi
   * (`reviewSettings.requireCompletion`).
   *
   * Xato bo'lsa **`false`** qaytadi, moderatsiyadagidek oxirgi
   * qiymatga qaytmaydi: bu yerda xavfsiz taraf — shartni
   * qo'llamaslik. Sozlama o'qilmagani uchun odamni baho
   * qoldirishdan to'sib qo'yish nomutanosib; o'qilmagan sharh esa
   * moderatsiyadan baribir o'tadi.
   */
  async requiresCompletion(): Promise<boolean> {
    if (this.completionCache && this.completionCache.expiresAt > Date.now()) {
      return this.completionCache.required;
    }

    let required = REVIEW_SETTINGS_DEFAULT.requireCompletion;
    try {
      const raw = (await this.settings.get('reviewSettings')) as Record<string, unknown> | null;
      const value = raw?.requireCompletion;
      // Faqat haqiqiy `boolean`: admin bo'sh satr yoki `null`
      // saqlab qo'ysa standart qoladi.
      if (typeof value === 'boolean') required = value;
    } catch (error) {
      this.logger.error("Sharh sozlamasi o'qilmadi — shart qo'llanmaydi.", error as Error);
      return REVIEW_SETTINGS_DEFAULT.requireCompletion;
    }

    this.completionCache = { required, expiresAt: Date.now() + CACHE_TTL_MS };
    return required;
  }

  /** `earnRules[REVIEW]` — mukofot miqdori va `minChars`. */
  async getRewardRule(): Promise<EarnRule> {
    return (await this.gamification.getEarnRules())[AcornCode.REVIEW];
  }
}
