import { createHash } from 'crypto';
import { LocalizedText } from '@common/localization';
import { NameFormat } from './leaderboard-settings';
import { renderTemplate } from './referral-settings';

/**
 * Reyting qatoridagi ism (social.md §4.2, `nameFormat`).
 *
 * Familiya to'liq ko'rsatilmasligi — standart: reyting ommaviy
 * ro'yxat, "Madina A." esa odamni tanitadi, lekin qidirib
 * topishga yetarli emas.
 */
export function displayName(fullName: string | null, format: NameFormat): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';

  if (format === 'FULL_NAME') return parts.join(' ');
  if (format === 'FIRST_NAME' || parts.length === 1) return parts[0];
  return `${parts[0]} ${firstLetter(parts[1])}.`;
}

/**
 * So'zning birinchi **harfi**.
 *
 * O'zbek lotin alifbosida `oʻ` va `gʻ` — bitta harf, ya'ni
 * "O'rinov" ning bosh harfi "O" emas, "O'". Apostrofning bir
 * necha ko'rinishi ishlatiladi (`'`, `ʻ`, `ʼ`, `’`) — hammasi
 * qabul qilinadi, chunki ism klaviaturadan kiritiladi.
 */
const APOSTROPHES = "'\u02bb\u02bc\u2018\u2019";

function firstLetter(word: string): string {
  const chars = [...word];
  const head = chars[0].toUpperCase();
  return chars[1] && APOSTROPHES.includes(chars[1]) ? head + chars[1] : head;
}

/** Avatar o'rnidagi bosh harflar ("Madina Aliyeva" → "MA"). */
export function initialsOf(fullName: string | null): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  const letters = parts.slice(0, 2).map(firstLetter);
  return letters.join('');
}

/**
 * `ANONYMOUS` foydalanuvchining doimiy raqami.
 *
 * `userId` dan **hisoblanadi**, saqlanmaydi: raqam har so'rovda
 * bir xil bo'lishi kerak (§4.2), yangi ustun esa faqat shu
 * ko'rsatkich uchun ortiqcha. Hech qanday maxfiy ma'lumot
 * oshkor bo'lmaydi — hash bir tomonlama va qisqartirilgan.
 *
 * **Olti xonali** (dizayndagi namunada to'rtta): to'rt xonada
 * 9 000 ta variant bor, ya'ni 100 qatorli sahifada ikkita
 * "Kitobxon #4821" chiqish ehtimoli 40% atrofida — bu
 * foydalanuvchiga xato bo'lib ko'rinardi.
 */
export function anonymousNumber(userId: string): number {
  const digest = createHash('sha256').update(userId).digest();
  return (digest.readUInt32BE(0) % 900_000) + 100_000;
}

export function anonymousName(userId: string, template: LocalizedText): LocalizedText {
  return renderTemplate(template, { n: anonymousNumber(userId) });
}
