import { cyrillicToLatin, hasCyrillic } from '@modules/search/transliterate';
import { ReviewAutoFlag, ReviewStatus } from './review-status.enum';

/** Ko'rinish rejimi (`moderation.md` §7.3). */
export type ModerationMode = 'POST' | 'PRE';

export interface AutoModerationRules {
  isEnabled: boolean;
  /** Normallashtirilgan (kichik harf, lotin) so'zlar. */
  bannedWords: readonly string[];
  hideLinks: boolean;
  hidePhoneNumbers: boolean;
}

export interface ReviewModerationRules {
  mode: ModerationMode;
  auto: AutoModerationRules;
}

const MAX_WORDS = 500;
/**
 * Eng qisqa taqiqlangan so'z — **ikki** belgi.
 *
 * Hujjatda chegara `1` (§7.3), lekin bir belgili so'z
 * `includes` bilan deyarli har qanday matnga mos keladi va
 * butun sharhlar oqimini yashirib qo'yardi. Bu — ataylab
 * qilingan chetlanish.
 */
const WORD_MIN = 2;
const WORD_MAX = 50;

/**
 * Standart **`POST`** — spetsifikatsiyada (`moderation.md` §7.3)
 * shunday yozilgan va prodda ham shu ishlab turgan: sharh darhol
 * ko'rinadi, admin keraksizini keyin yashiradi.
 *
 * 2026-11-05 da bu standart `PRE` ga o'zgartirilgan va hujjatga
 * "mahsulot egasi qarori" deb yozilgan edi. Bunday qaror
 * **bo'lmagan** — o'zgarish texnik mulohazadan kelib chiqqan.
 * 2026-11-13 da mahsulot egasi spetsifikatsiyadagi holatni
 * tasdiqladi va standart qaytarildi.
 */
export const DEFAULT_REVIEW_MODERATION: Readonly<ReviewModerationRules> = Object.freeze({
  mode: 'POST' as ModerationMode,
  auto: Object.freeze({
    isEnabled: false,
    bannedWords: Object.freeze([]) as readonly string[],
    hideLinks: true,
    hidePhoneNumbers: true,
  }),
});

/**
 * Sozlamani o'qiydi (`moderation.md` §7.3).
 *
 * Noto'g'ri qiymat **standartga qaytadi**, xato tashlanmaydi:
 * sozlama buzuq bo'lsa ham sharh yozish to'xtab qolmasligi kerak.
 */
export function parseReviewModeration(raw: unknown): ReviewModerationRules {
  const root = asRecord(raw);
  const auto = asRecord(root?.autoModeration);

  return {
    // Noma'lum qiymat standartga (`POST`) qaytadi — sozlamaning
    // yo'qligi rejimni jimgina almashtirib yubormasin.
    //
    // Registr va bo'shliq **e'tiborsiz** (`asMode`): sozlama
    // sxemasiz JSONB va admin `"pre"` deb yozsa panel xato
    // bermaydi. Qat'iy solishtirishda bunday qiymat jimgina
    // `POST` ga tushar va moderatsiya navbati hech qachon
    // yoqilmay qolardi — ya'ni yozuv xatosi aynan xavfli
    // tomonga ketardi.
    mode: asMode(root?.moderationMode),
    auto: {
      isEnabled: auto?.enabled === true,
      bannedWords: parseWords(auto?.bannedWords),
      // Standart — **yoqilgan**: `autoModeration.enabled` o'chiq
      // bo'lsa baribir ishlamaydi, yoqilganda esa havola va
      // telefon odatda keraksiz (§7.3 jadvali).
      hideLinks: auto?.hideLinks !== false,
      hidePhoneNumbers: auto?.hidePhoneNumbers !== false,
    },
  };
}

function parseWords(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];

  const words: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const word = normalize(item.trim());
    if (word.length < WORD_MIN || word.length > WORD_MAX) continue;
    if (seen.has(word)) continue;
    seen.add(word);
    words.push(word);
    if (words.length >= MAX_WORDS) break;
  }
  return words;
}

/**
 * Solishtirish uchun shakl: kichik harf va **lotin**.
 *
 * Taqiqlangan so'z lotinda yozilgan bo'lsa ham kirill matnda
 * topilishi kerak (§7.3: "lotin/kirill farqisiz"), shuning uchun
 * ikkala tomon ham bitta yozuvga keltiriladi.
 */
function normalize(value: string): string {
  const lower = value.toLocaleLowerCase('uz');
  return hasCyrillic(lower) ? cyrillicToLatin(lower) : lower;
}

/**
 * Havola: `http(s)://`, `www.` yoki **yo'li bor** ochiq domen
 * (`falaqnashr.uz/kitob`).
 *
 * Yo'lsiz ochiq domen ataylab tekshirilmaydi: o'zbek tilida
 * nuqtadan keyin bo'shliq qo'yilmasa, oddiy gap ham domenga
 * o'xshab qoladi — "Zo'r kitob.Biz oilamiz bilan o'qidik" da
 * `kitob.biz` TLD bilan mos keladi va halol sharh **jimgina**
 * yashirilardi. `uz`, `ru`, `me` bilan ham xuddi shunday.
 * Foydalanuvchiga sababi aytilmaydi, shuning uchun bu yerda
 * noto'g'ri ushlash o'tkazib yuborishdan qimmatroq.
 */
const LINK = /(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(uz|com|ru|net|org|io|me|info|biz|t\.me)\/\S/i;

/**
 * Telefon raqami: 9 va undan ko'p raqam ketma-ketligi.
 *
 * To'qqiz — eng qisqa o'zbek mobil raqami (`90 123 45 67`).
 * Ettita bo'lsa, oradagi ajratuvchilar tufayli oddiy sonlar ham
 * tushardi: "Muallif (1991-2026) haqida" sakkiz raqam beradi.
 *
 * Nuqta **ajratuvchi emas**: o'zbek raqamlarida ishlatilmaydi,
 * lekin "3.14159265" kabi sonni telefonga aylantirardi.
 */
const PHONE_DIGITS = 9;

/** Raqamlar orasida kelsa ketma-ketlikni uzmaydigan belgilar. */
const PHONE_SEPARATORS = ' -()+';

/**
 * Matnni tekshiradi (§7.3).
 *
 * Bo'sh natija — hammasi joyida. Qoida o'chiq bo'lsa hech narsa
 * tekshirilmaydi: sozlamani o'qish bilan qarorni bitta joyda
 * ushlab turamiz, chaqiruvchi faqat natijaga qaraydi.
 */
export function screenReview(
  text: string | null | undefined,
  rules: AutoModerationRules,
): ReviewAutoFlag[] {
  if (!rules.isEnabled) return [];

  const raw = (text ?? '').trim();
  if (!raw) return [];

  const flags: ReviewAutoFlag[] = [];
  if (rules.bannedWords.length) {
    const haystack = normalize(raw);
    if (rules.bannedWords.some((word) => haystack.includes(word))) {
      flags.push(ReviewAutoFlag.BANNED_WORD);
    }
  }
  if (rules.hideLinks && LINK.test(raw)) {
    flags.push(ReviewAutoFlag.LINK);
  }
  if (rules.hidePhoneNumbers && hasPhone(raw)) {
    flags.push(ReviewAutoFlag.PHONE);
  }
  return flags;
}

function hasPhone(text: string): boolean {
  let digits = 0;
  for (const char of text) {
    if (char >= '0' && char <= '9') {
      digits += 1;
      if (digits >= PHONE_DIGITS) return true;
    } else if (!PHONE_SEPARATORS.includes(char)) {
      // Ajratuvchi emas — ketma-ketlik uziladi.
      digits = 0;
    }
  }
  return false;
}

/**
 * Ilovada ko'rinadigan holatlar (§4 jadvali).
 *
 * `POST` (standart) — `PENDING` darhol ko'rinadi, admin keyin
 * yashiradi. `PRE` — faqat `APPROVED` ko'rinadi. Muallif o'z
 * sharhini har holatda ko'radi (BACKEND_API §3.24), shuning
 * uchun bu ro'yxat **begona** sharhlarga qo'llanadi.
 */
export function visibleStatuses(mode: ModerationMode): ReviewStatus[] {
  return mode === 'PRE' ? [ReviewStatus.APPROVED] : [ReviewStatus.PENDING, ReviewStatus.APPROVED];
}

/** Signal kodidan moderatsiya sababi: `AUTO: LINK`. */
export function autoReason(flags: readonly ReviewAutoFlag[]): string | null {
  return flags.length ? `AUTO: ${flags.join(', ')}` : null;
}

/** Sozlamadagi rejim nomi; `PRE` dan boshqasi — standart `POST`. */
function asMode(raw: unknown): ModerationMode {
  return typeof raw === 'string' && raw.trim().toUpperCase() === 'PRE' ? 'PRE' : 'POST';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
