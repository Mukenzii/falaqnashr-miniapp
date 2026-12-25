import { AfterInsert, AfterLoad, AfterUpdate, Column, Entity } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { LocalizedText } from '@common/localization';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { PlanFeature } from './plan-feature.types';
import { SubscriptionTier } from './subscription-tier.enum';

/**
 * Obuna tarifi (admin CRUD). Bir nechta reja bo'lishi mumkin (masalan 1 oy,
 * 1 yil). `SUBSCRIPTION` modelidagi kitoblar shu obuna bilan ochiladi.
 */
@Entity('subscription_plans')
export class SubscriptionPlan extends BaseEntity {
  @Column({ type: 'jsonb' })
  name: LocalizedText;

  @Column({ type: 'jsonb', nullable: true })
  description: LocalizedText | null;

  /** Narx — UZS, butun som. */
  @Column({ type: 'int' })
  price: number;

  /**
   * Chegirmagacha bo'lgan narx — UZS. Admin belgilaydi (masalan oylik narx
   * davrga ko'paytirilgani: 29 999 x 12 = 359 988). `null` — chegirma yo'q,
   * ilova chizilgan narxni ko'rsatmaydi. `price`dan katta bo'lishi shart.
   */
  @Column({ type: 'int', nullable: true })
  oldPrice: number | null;

  /**
   * Chegirma foizi (masalan 31). **Bazada saqlanmaydi** — `oldPrice` va `price`
   * dan hisoblanadi, shunda ikkisi bir-biriga mos kelmay qolishi mumkin emas.
   * Chegirma bo'lmasa `null`.
   */
  discountPercent: number | null;

  /**
   * Har yuklash/yozishdan keyin foizni qayta hisoblaydi. Uch hook ham kerak:
   * `AfterLoad` — o'qishda, `AfterInsert`/`AfterUpdate` — yaratish/yangilash
   * javobida ham maydon to'g'ri qaytsin.
   */
  @AfterLoad()
  @AfterInsert()
  @AfterUpdate()
  computeDiscountPercent(): void {
    this.discountPercent =
      this.oldPrice && this.oldPrice > this.price
        ? Math.round(((this.oldPrice - this.price) / this.oldPrice) * 100)
        : null;
  }

  /** Obuna muddati, kun (masalan 30, 365). */
  @Column({ type: 'int' })
  periodDays: number;

  /**
   * Tarif qaysi formatlarni qamraydi: `["AUDIO"]`, `["EBOOK"]` yoki ikkalasi.
   * Admin tarif yaratishda tanlaydi — yangi kombinatsiya uchun kod o'zgarmaydi.
   * Bo'sh/berilmagan bo'lsa ikkalasi deb qaraladi (eski tariflar uchun).
   */
  @Column({ type: 'jsonb', default: () => `'["AUDIO","EBOOK"]'` })
  formats: BookFormat[];

  /**
   * Tarif kartasida ko'rsatiladigan afzalliklar (mobil ilova UI'si).
   * Bo'sh massiv — ilova bo'limni ko'rsatmaydi.
   */
  @Column({ type: 'jsonb', default: () => `'[]'` })
  features: PlanFeature[];

  // ── v2 ko'rinish maydonlari (PUT /admin/subscription-plans/:id/v2) ──
  // Kirish huquqiga ta'sir qilmaydi — uning yagona manbai `formats`.

  /**
   * Daraja. `formats` ga mos bo'lishi shart: SILVER ⇔ [EBOOK],
   * GOLD ⇔ [EBOOK, AUDIO]. `null` — admin hali belgilamagan.
   */
  @Column({ type: 'enum', enum: SubscriptionTier, nullable: true })
  tier: SubscriptionTier | null;

  /** Muddat oyda (1/3/12) — `periodDays` ga mos bo'lishi shart. */
  @Column({ type: 'int', nullable: true })
  periodMonths: number | null;

  /** Karta nishoni ("Eng foydali", "Tavsiya"). `null` — nishon ko'rsatilmaydi. */
  @Column({ type: 'jsonb', nullable: true })
  badge: LocalizedText | null;

  /** Tariflar ro'yxatida ajratib ko'rsatiladimi. */
  @Column({ type: 'boolean', default: false })
  isRecommended: boolean;

  /** Tarif ikonkasi (R2). `POST /subscription-plans/:id/icon` bilan yuklanadi. */
  @Column({ type: 'varchar', nullable: true })
  iconUrl: string | null;

  /**
   * Fiskalizatsiya (Payme soliq cheki) — MXIK/ИКПУ kodi (tasnif.soliq.uz).
   * Bo'sh bo'lsa `.env` dagi global default ishlatiladi.
   */
  @Column({ type: 'varchar', nullable: true })
  mxikCode: string | null;

  /** Fiskalizatsiya — o'lchov birligi kodi (MXIK'ga bog'liq package_code). */
  @Column({ type: 'varchar', nullable: true })
  packageCode: string | null;

  /** Fiskalizatsiya — QQS foizi (masalan 12; QQS'siz bo'lsa 0). */
  @Column({ type: 'int', nullable: true })
  vatPercent: number | null;

  // ── Kirish narxi (B4) va voris tarif (B3) — 2026-12-12 ──

  /**
   * Ro'yxatdan o'tgandan keyingi oynadagi narx (masalan 159 999).
   * `introWindowHours` bilan **birga** beriladi va `price` dan kichik
   * bo'lishi shart (`plan-pricing.ts`). Faqat birinchi pulli obunaga.
   */
  @Column({ type: 'int', name: 'intro_price', nullable: true })
  introPrice: number | null;

  /** Kirish narxi oynasi, soat (72 = 3 kun), `users.created_at` dan sanaladi. */
  @Column({ type: 'int', name: 'intro_window_hours', nullable: true })
  introWindowHours: number | null;

  /**
   * Sotuvdan olinganda o'rnini bosuvchi tarif.
   *
   * Qaror (2026-12-12): Gold va Silver olib tashlanadi, joriy
   * obunachilar muddati tugaguncha eski tarifda qoladi, **avtomatik
   * yangilash esa yangi tarifga o'tadi**. Usiz yangilash to'xtab
   * qolardi — skaner sotilmaydigan tarif uchun pul yechmaydi.
   *
   * FK emas: voris ham keyinchalik sotuvdan olinishi mumkin, zanjir
   * yangilash paytida kuzatiladi (`resolveRenewalPlan`).
   */
  @Column({ type: 'uuid', name: 'successor_plan_id', nullable: true })
  successorPlanId: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;
}
