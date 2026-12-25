import { randomInt } from 'crypto';

/**
 * Sovg'a kodi: 12 belgi, 31 belgili alifbo (~59 bit), `XXXX-XXXX-XXXX`.
 * Chalkash belgilar (`0/O`, `1/I/L`) yo'q — kod qo'lda ham kiritiladi.
 */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LENGTH = 12;

export function generateGiftCode(): string {
  let raw = '';
  for (let i = 0; i < LENGTH; i++) raw += ALPHABET[randomInt(ALPHABET.length)];
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
}

/**
 * Foydalanuvchi kiritgan kodni saqlangan ko'rinishga keltiradi (katta
 * harf, defislar qayta qo'yiladi). Shaklga mos kelmasa — `null`.
 */
export function normalizeGiftCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (raw.length !== LENGTH || [...raw].some((ch) => !ALPHABET.includes(ch))) return null;
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
}
