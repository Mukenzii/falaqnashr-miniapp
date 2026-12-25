import { randomInt } from 'crypto';

/**
 * Kod alifbosi — o'xshash belgilarsiz.
 *
 * `0/O`, `1/I/L` olib tashlangan: kod og'zaki aytiladi va qo'lda
 * kiritiladi, adashish esa "kod ishlamadi" degan murojaatga
 * aylanadi.
 */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** Kod uzunligi: 31^6 ≈ 8.9·10⁸ — taxmin qilib topib bo'lmaydi. */
export const INVITE_CODE_LENGTH = 6;

/** Kriptografik tasodifiy taklif kodi. */
export function generateInviteCode(): string {
  let code = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
}

/**
 * Foydalanuvchi kiritgan kodni me'yorlashtiradi.
 *
 * Havoladan nusxa olinganda bo'sh joy va kichik harf keladi;
 * alifboda yo'q belgi bo'lsa `null` — bazaga bormaymiz.
 */
export function normalizeInviteCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  if (code.length !== INVITE_CODE_LENGTH) return null;
  for (const char of code) {
    if (!ALPHABET.includes(char)) return null;
  }
  return code;
}
