/**
 * Faqat provayder tasdiqlagan email qaytadi. Tasdiqlanmagan email bo'yicha
 * mavjud akkauntga ulab bo'lmaydi — aks holda begona email yozilgan
 * Google/Apple akkaunt o'sha email egasining akkauntiga kirardi.
 * Apple `email_verified` ni ba'zan `"true"` satri sifatida beradi.
 */
export function verifiedEmail(email: unknown, emailVerified: unknown): string | null {
  if (typeof email !== 'string' || !email) return null;
  return emailVerified === true || emailVerified === 'true' ? email : null;
}
