import { createHash } from 'node:crypto';

/** Chekdagi raqam prefiksi — "Falaq Nashr". */
const PREFIX = 'FN';

/** Raqamli qismning uzunligi (dizayndagi namuna: FN-270823-00418). */
const SERIAL_LENGTH = 5;

/** Biznes vaqt mintaqasi (Toshkent, +05:00) — chekdagi sana shunga qarab. */
const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

/**
 * Chekda ko'rsatiladigan tranzaksiya raqami: `FN-YYMMDD-NNNNN` (§3.32).
 *
 * Bu Payme'ning ichki id'si emas — foydalanuvchi va qo'llab-quvvatlash
 * xizmati bir-biriga aytadigan qisqa raqam. Shuning uchun u **barqaror**
 * bo'lishi shart: bir xil to'lov har safar bir xil raqam berishi kerak.
 *
 * Bazada hisoblagich ustuni yo'q, shuning uchun raqamli qism Payme
 * tranzaksiya id'sidan deterministik hosil qilinadi: bir xil kirish → bir
 * xil chiqish, yangi ustun va migratsiya kerak emas.
 *
 * **Takrorlanmaslik kafolatlanmaydi.** Tug'ilgan kun paradoksi bo'yicha
 * 100 000 variantda bir kunlik to'lovlar soni ~372 ga yetganda to'qnashuv
 * ehtimoli 50% ga chiqadi; hozirgi hajmda (kuniga bir nechta) u juda
 * past, lekin nol emas. Shuning uchun raqam **yagona kalit emas** —
 * qidirishda sana bilan birga ishlatiladi. Agar kerak bo'lsa, haqiqiy
 * unikal raqam uchun bazaga kunlik hisoblagich ustuni qo'shiladi.
 *
 * Sana biznes mintaqasida (Toshkent, +05:00) hisoblanadi: aks holda
 * yarim tundan keyingi to'lovlarda chekdagi "Sana" va tranzaksiya
 * raqamidagi kun bir-biriga to'g'ri kelmas edi.
 */
export function buildTransactionNumber(paymeId: string, createdAt: Date): string {
  const local = new Date(createdAt.getTime() + TASHKENT_OFFSET_MS);
  const yy = String(local.getUTCFullYear() % 100).padStart(2, '0');
  const mm = String(local.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(local.getUTCDate()).padStart(2, '0');

  const digest = createHash('sha256').update(paymeId).digest();
  const serial = digest.readUInt32BE(0) % 10 ** SERIAL_LENGTH;

  return `${PREFIX}-${yy}${mm}${dd}-${String(serial).padStart(SERIAL_LENGTH, '0')}`;
}

/**
 * Telefon raqamini chek uchun niqoblaydi: `+998 •• ••• •• ••`.
 * Chek ulashilishi mumkin (§3.32 "Ulashish"), shuning uchun to'liq raqam
 * javobga umuman chiqmaydi.
 */
export function maskPhone(phone: string | null): string | null {
  if (!phone) {
    return null;
  }
  const digits = phone.replace(/\D/g, '');
  // Mamlakat kodi (998) ko'rinib turadi, qolgani yopiq — dizayndagi shakl.
  const country = digits.startsWith('998') ? '+998' : `+${digits.slice(0, 3)}`;
  return `${country} •• ••• •• ••`;
}
