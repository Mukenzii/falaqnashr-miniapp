/**
 * Tizimdagi foydalanuvchi rollari.
 * - USER        — oddiy mobil ilova foydalanuvchisi
 * - ADMIN       — admin panel boshqaruvchisi (kontent, kolleksiya, moderatsiya)
 * - SUPER_ADMIN — to'liq huquq (adminlarni boshqarish, tizim sozlamalari)
 */
export enum Role {
  USER = 'USER',
  ADMIN = 'ADMIN',
  SUPER_ADMIN = 'SUPER_ADMIN',
}
