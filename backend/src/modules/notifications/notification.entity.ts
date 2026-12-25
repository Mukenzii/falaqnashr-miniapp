import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import {
  NotificationCategory,
  NotificationSubtype,
  NotificationType,
} from './notification-type.enum';

/** Bildirishnoma ostidagi tugma (§3.25). */
export interface NotificationAction {
  label: string;
  deepLink: string;
}

/** In-app bildirishnoma (har foydalanuvchiga alohida yozuv). */
@Entity('notifications')
@Index(['userId', 'isRead'])
@Index(['userId', 'createdAt'])
// Qo'lda yuborish takrorlanmasin: ish qayta berilsa o'sha
// foydalanuvchiga ikkinchi yozuv yaratilmaydi. **Entity'da
// e'lon qilinishi shart** — aks holda dev'dagi
// `DB_SYNCHRONIZE` uni "ortiqcha" deb o'chirib yuboradi.
@Index('UQ_notifications_send', ['userId', 'sendId'], {
  unique: true,
  where: '"send_id" IS NOT NULL',
})
// Shablonning kunlik chegarasi shu indeks bilan sanaladi.
@Index('IDX_notifications_template', ['userId', 'templateCode', 'createdAt'])
export class Notification extends BaseEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'enum', enum: NotificationType })
  type: NotificationType;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ type: 'boolean', default: false })
  isRead: boolean;

  /**
   * Bog'liq **kitob** id'si. Ilova buni kitob id deb oladi va
   * `GET /books/:refId` ni yuklaydi, shuning uchun kitobga bog'liq
   * bo'lmagan turlarda (`ACHIEVEMENT`, `SUBSCRIPTION_EXPIRY`, `SYSTEM`)
   * **null** bo'ladi — manzil `deepLink` da (§3.25).
   */
  @Column({ type: 'uuid', nullable: true })
  refId: string | null;

  /** `NEW_BOOK` ning kichik turi — shablon shu bo'yicha tanlanadi. */
  @Column({ type: 'enum', enum: NotificationSubtype, nullable: true })
  subtype: NotificationSubtype | null;

  /** Sarlavha ustidagi kichik yozuv ("YANGI AUDIOKITOB"). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  eyebrow: string | null;

  /** Kitob muqovasi yoki boshqa rasm. */
  @Column({ type: 'varchar', nullable: true })
  imageUrl: string | null;

  /** Chiplar: `["6 s 20 d", "16 bob"]`. */
  @Column({ type: 'jsonb', nullable: true })
  meta: string[] | null;

  /** Tugmalar: `[{ label: "Tinglash", deepLink: "falaq://book/:id/listen" }]`. */
  @Column({ type: 'jsonb', nullable: true })
  actions: NotificationAction[] | null;

  /** Butun bildirishnoma bosilganda ochiladigan manzil. */
  @Column({ type: 'varchar', nullable: true })
  deepLink: string | null;

  /** Yuboruvchi nomi ("Falaq Nashr"). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  sender: string | null;

  /**
   * Adminning aniq tanlagan kategoriyasi (§8).
   *
   * `null` — turdan hosil qilinadi (`categoryOf`). Odatda shunday:
   * ikkita manba bo'lsa ular bir-biridan ajralib ketardi. Ustun
   * faqat qo'lda yuborishda to'ldiriladi, chunki admin xabarni
   * boshqa tabga qo'yishi mumkin.
   */
  @Column({ type: 'varchar', length: 16, nullable: true })
  category: NotificationCategory | null;

  /**
   * Qo'lda yuborishning id'si (§8); avtomatik yozuvlarda `null`.
   *
   * Jim soatlardan keyingi push aynan shu yozuv egalariga
   * yuboriladi, `(userId, send_id)` unikal indeksi esa ish
   * qayta yuborilganda takror yozuvni to'xtatadi.
   */
  @Column({ type: 'uuid', name: 'send_id', nullable: true })
  sendId: string | null;

  /**
   * Avtomatik shablon kodi (§4.2); qo'lda yuborishda `null`.
   *
   * `dailyLimit` bitta **shablon** uchun: bitta turda bir
   * nechta shablon bor, turga qarab sanash noto'g'ri chegara
   * berardi.
   */
  @Column({ type: 'varchar', length: 64, name: 'template_code', nullable: true })
  templateCode: string | null;

  /**
   * Push yuborilgan vaqt (§4.3 cheklovlari uchun).
   *
   * `null` — faqat ilova ichida ko'rindi: push o'chirilgan,
   * jim soatlarga tushgan yoki kunlik chegaradan oshgan.
   */
  @Column({ type: 'timestamptz', name: 'pushed_at', nullable: true })
  pushedAt: Date | null;
}
