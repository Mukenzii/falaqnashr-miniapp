/**
 * `deepLink` tekshiruvi (`V2_ROADMAP` 7-bosqich eslatmasi).
 *
 * Ilova bildirishnomadagi havola bo'yicha **navigatsiya
 * qiladi**, ya'ni havola — bu kod ishga tushirish nuqtasi.
 * Adminka orqali `javascript:` yoki `data:` havolasi kiritilsa,
 * u ilovaning WebView'ida yoki brauzerida ochilib ketishi
 * mumkin. Shuning uchun **oq ro'yxat**: faqat ilovaning o'z
 * sxemasi va `https`.
 *
 * `http` ham yo'q: ochiq ulanish orqali havolani o'rtada
 * almashtirib qo'yish mumkin.
 */
const ALLOWED_SCHEMES = ['falaq:', 'https:'];

/** Eng uzun havola (§8). */
export const MAX_DEEP_LINK = 500;

/**
 * Havola yaroqlimi.
 *
 * Bo'sh satr — havola yo'q degani va u ham yaroqli: shablonlarda
 * `deepLink: ""` ishlatiladi.
 */
export function isAllowedDeepLink(value: string): boolean {
  const link = value.trim();
  if (!link) return true;
  if (link.length > MAX_DEEP_LINK) return false;

  // Shablonlardagi `{bookId}` kabi o'rin egallovchilar `URL` ni
  // yiqitmasligi uchun oldin olib tashlanadi.
  const probe = link.replace(/\{[a-zA-Z0-9_]+\}/g, 'x');
  try {
    return ALLOWED_SCHEMES.includes(new URL(probe).protocol);
  } catch {
    return false;
  }
}
