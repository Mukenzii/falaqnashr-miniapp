import { LocalizedText } from '@common/localization';

/**
 * Tarif kartasida ko'rsatiladigan bitta afzallik (mobil ilova UI'si uchun).
 * Avval ilovada qotib yozilgan edi — endi admin kiritadi, shunda yangi tarif
 * qo'shilganda ilovani qayta chiqarish shart emas.
 *
 * @example
 * { title: { uz: 'Oflayn kirish' },
 *   subtitle: { uz: 'Yuklab oling va istalgan joyda foydalaning' } }
 */
export interface PlanFeature {
  /** Qalin sarlavha (masalan "Oflayn kirish"). */
  title: LocalizedText;
  /** Ostidagi izoh. Kerak bo'lmasa `null`. */
  subtitle: LocalizedText | null;
}
