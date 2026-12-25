import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import { SubscriptionPlan } from './subscription-plan.entity';
import { SubscriptionStatus } from './subscription-status.enum';
import { SubscriptionSource } from './subscription-source.enum';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { PaymeCard } from '@modules/payment/payme/subscribe/payme-card.entity';

/**
 * Foydalanuvchi obunasi. Faol (ACTIVE && expiresAt > hozir) bo'lsa
 * `SUBSCRIPTION` kitoblari ochiladi. Litsenziya muddati obuna tugashi bilan
 * cheklanadi (min(30 kun, obuna tugashi)).
 */
@Entity('user_subscriptions')
@Index(['userId', 'status'])
/**
 * Avtomatik yangilash skaneri uchun: `autoRenew = true` bo'lgan qatorlar
 * **juda kam**, shuning uchun partial indeks butun jadvalni o'qishdan
 * saqlaydi. Metadata'da e'lon qilinadi, aks holda `DB_SYNCHRONIZE=true`
 * uni tushirib yuborardi.
 */
@Index('IDX_user_subscriptions_auto_renew', ['expiresAt'], { where: '"autoRenew" = true' })
/**
 * Bir obunaga umri bo'yicha faqat **bitta tirik** yangilanish.
 *
 * Butunlik cheklovi, nafaqat tezlik:
 * - skaner ishi yiqilib BullMQ uni takrorlasa, ikkinchi `PENDING`
 *   qator bitta davr uchun ikki marta pul yechishga olib kelardi;
 * - shart `PENDING` bilan cheklangan bo'lsa, yangilanish
 *   **faollashgandan keyin** (`ACTIVE`) cheklov ishlamay qolardi va
 *   ertasi kungi yurish yangi qator yasab, yana pul yechardi — aynan
 *   shu xato topilgan edi.
 *
 * `CANCELLED` (pul qaytarilgan) chetda: o'shanda yangilanish
 * bo'lmagan deb hisoblanadi.
 */
@Index('UQ_user_subscriptions_live_renewal', ['renewedFromId'], {
  unique: true,
  where: `"status" IN ('PENDING', 'ACTIVE') AND "renewedFromId" IS NOT NULL AND deleted_at IS NULL`,
})
export class UserSubscription extends BaseEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => SubscriptionPlan, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'planId' })
  plan: SubscriptionPlan;

  @Column({ type: 'uuid' })
  planId: string;

  @Column({
    type: 'enum',
    enum: SubscriptionStatus,
    default: SubscriptionStatus.PENDING,
  })
  status: SubscriptionStatus;

  @Column({ type: 'timestamptz', nullable: true })
  startsAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  /**
   * Muddat tugaganda saqlangan karta bilan avtomatik yangilanadimi.
   *
   * Bayroq **bitta** qatorda turadi: yangilanish muvaffaqiyatli bo'lsa
   * u yangi qatorga o'tadi va eskisida `false` bo'ladi. Aks holda eski
   * (muddati o'tgan, lekin hali `ACTIVE`) qator skanerga qayta tushib,
   * yana pul yechilardi — jadvalda `ACTIVE`'ni `EXPIRED` ga
   * o'tkazadigan avtomatik ish yo'q.
   */
  @Column({ type: 'boolean', default: false })
  autoRenew: boolean;

  /**
   * Avtomatik yangilashda pul yechiladigan karta.
   *
   * Karta o'chirilsa `NULL` bo'ladi va yangilanish **to'xtaydi** (keyingi
   * urinishda "karta yo'q" deb o'chiriladi va foydalanuvchiga xabar
   * beriladi) — bu "o'chirilgan kartadan pul yechish" dan afzal.
   */
  @ManyToOne(() => PaymeCard, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'renewCardId',
    foreignKeyConstraintName: 'FK_user_subscriptions_renew_card',
  })
  renewCard: PaymeCard | null;

  @Column({ type: 'uuid', nullable: true })
  renewCardId: string | null;

  /**
   * Ketma-ket muvaffaqiyatsiz yangilash urinishlari soni. Chegaraga
   * yetganda `autoRenew` o'chiriladi (`subscription.autoRenew.maxAttempts`).
   * Muvaffaqiyatdan keyin nolga qaytadi.
   */
  @Column({ type: 'int', default: 0 })
  renewAttempts: number;

  /**
   * Bu qator qaysi obunani yangilash uchun yaratilgan.
   *
   * Yangilanish **yangi qator** sifatida yoziladi (narx, formatlar va
   * muddat snapshot'i shunday saqlanadi). Bu havola bo'lmasa, har
   * kunlik skaner yangi `PENDING` qator yasab, ularni cheksiz
   * ko'paytirardi — mavjudini topish uchun kerak.
   */
  @ManyToOne(() => UserSubscription, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'renewedFromId',
    foreignKeyConstraintName: 'FK_user_subscriptions_renewed_from',
  })
  renewedFrom: UserSubscription | null;

  @Column({ type: 'uuid', nullable: true })
  renewedFromId: string | null;

  /** To'lov provayderi (Octobank) tranzaksiya id'si. */
  @Column({ type: 'varchar', nullable: true })
  txnId: string | null;

  /** Xarid summasi — UZS, butun som (to'lov vaqtidagi tarif narxi snapshot'i). */
  @Column({ type: 'int', default: 0 })
  amount: number;

  /**
   * Promokod bilan kelishilgan **yechiladigan** summa (UZS).
   *
   * Nega alohida ustun: `amount` to'lov o'tganda yoziladi, lekin
   * Payme chekni yaratishdan **oldin** summani so'raydi
   * (`getPaymentInfo`) — o'sha paytda qator hali `PENDING` va
   * narx tarifdan olinadi. Chegirma esa buyurtmaga biriktirilgan,
   * shuning uchun u yerda saqlanadi. `null` — chegirmasiz, narx
   * tarifdan olinadi (eski qatorlarning hammasi shunday).
   *
   * Avtomatik yangilashga **ko'chmaydi**: chegirma faqat birinchi
   * to'lovga (qaror, 2026-12-12), keyingi davr to'liq narxda.
   */
  @Column({ type: 'int', name: 'charge_amount', nullable: true })
  chargeAmount: number | null;

  /** Qaysi promokod qo'llangani — hisobot va qo'llab-quvvatlash uchun. */
  @Column({ type: 'uuid', name: 'promo_code_id', nullable: true })
  promoCodeId: string | null;

  /**
   * Buyurtmaga **kirish narxi** qo'llanganmi (B4).
   *
   * Narx buyurtma yaratilganda bir marta hisoblanadi. Belgisiz oyna
   * ichida o'nta buyurtma ochib, keyin hammasini arzon narxda to'lash
   * mumkin edi — hali birortasi to'lanmagani uchun har biri "birinchi
   * obuna" bo'lib ko'rinardi. Belgi bilan to'lov paytida qayta
   * tekshiriladi (`getPaymentInfo`): pulli obuna paydo bo'lgach,
   * qolgan arzon buyurtmalar to'lanmaydi.
   */
  @Column({ type: 'boolean', name: 'intro_price_applied', default: false })
  introPriceApplied: boolean;

  /**
   * Qamralgan formatlar — **xarid vaqtidagi tarif snapshot'i** (`amount` kabi).
   * Admin keyin tarifni tahrirlasa, pulini to'lagan obunachi sotib olgan
   * narsasini yo'qotmaydi. `null` — migratsiyadan oldingi yozuv, ikkalasi
   * deb qaraladi.
   */
  @Column({ type: 'jsonb', nullable: true })
  formats: BookFormat[] | null;

  /**
   * Obuna qanday paydo bo'lgani — ilova xaridlar tarixida to'lovsiz
   * obunalarni ajratish uchun o'qiydi (§3.31). Kirish huquqiga ta'sir
   * qilmaydi. Default `PAYMENT`: migratsiyadan oldingi yozuvlarning
   * deyarli hammasi to'lov (admin sovg'alari `txnId` bo'yicha ajratildi).
   */
  @Column({ type: 'enum', enum: SubscriptionSource, default: SubscriptionSource.PAYMENT })
  source: SubscriptionSource;
}
