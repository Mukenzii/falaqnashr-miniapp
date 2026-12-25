import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * Nishonning kamyobligi: unga ega faol foydalanuvchilar ulushi
 * (BACKEND_API.md §3.7, "o'quvchilarning atigi 12% ida bor").
 *
 * Kunlik cron yozadi. Har `GET /me/badges` da sanab chiqish
 * butun `user_badges` jadvalini skanerlardi, natija esa kun
 * davomida deyarli o'zgarmaydi.
 *
 * Entity sifatida ham e'lon qilingan: dev'da sxema
 * `DB_SYNCHRONIZE` bilan quriladi, ya'ni faqat migratsiyada
 * bo'lgan jadval u yerda umuman paydo bo'lmasdi.
 */
@Entity('badge_rarity')
export class BadgeRarity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  code: string;

  /** `0..100`. */
  @Column({ type: 'smallint' })
  percent: number;

  @UpdateDateColumn({ type: 'timestamptz', name: 'computed_at' })
  computedAt: Date;
}
