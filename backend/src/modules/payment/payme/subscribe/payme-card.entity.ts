import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';

/**
 * Foydalanuvchining saqlangan Payme kartasi.
 *
 * **Karta raqami (PAN) bu yerda yo'q va hech qachon serverga tushmaydi:**
 * `cards.create` va OTP tasdiqlash ilovadan to'g'ridan Payme'ga ketadi
 * (`X-Auth` da faqat `merchant_id`, maxfiy kalit emas). Bizga faqat
 * tasdiqlangan **token** keladi — u ham shifrlangan holda saqlanadi
 * (`CardTokenCipher`).
 *
 * `maskedNumber` saqlash Payme hujjati bilan ruxsat etilgan ("Strok
 * mojet xranitsya na servere merchanta") — u PAN emas, ko'rsatish uchun.
 */
@Entity('payme_cards')
// Foydalanuvchining kartalar ro'yxati — eng ko'p ishlatiladigan so'rov.
@Index('IDX_payme_cards_user', ['userId'])
/**
 * Ikki **partial unique** indeks butunlik uchun (nafaqat tezlik) va
 * shuning uchun **entity metadata'sida** e'lon qilinadi, nafaqat
 * migratsiyada: TypeORM metadata'da yo'q indeksni `DB_SYNCHRONIZE=true`
 * da **tushirib yuboradi** — o'shanda bir foydalanuvchida ikki standart
 * karta paydo bo'lib, avto-yangilash qaysi birini olishini bilmasdi.
 * Nomlar migratsiyadagi nomlar bilan bir xil.
 */
@Index('UQ_payme_cards_token', ['userId', 'tokenFingerprint'], {
  unique: true,
  where: 'deleted_at IS NULL',
})
@Index('UQ_payme_cards_default', ['userId'], {
  unique: true,
  where: '"isDefault" = true AND deleted_at IS NULL',
})
export class PaymeCard extends BaseEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  // Nom migratsiyadagi bilan bir xil: aks holda `DB_SYNCHRONIZE` hash
  // nomli **ikkinchi** FK qo'shib qo'yardi.
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_payme_cards_user' })
  user: User;

  @Column({ type: 'uuid' })
  userId: string;

  /**
   * Shifrlangan Payme karta tokeni (`v1.<iv>.<tag>.<ct>`). Javoblarga
   * **hech qachon** chiqmaydi — DTO proyeksiyasi uni olib tashlaydi.
   */
  @Column({ type: 'text' })
  encryptedToken: string;

  /**
   * Token HMAC barmoq izi — bir kartani ikki marta qo'shishni aniqlash
   * uchun. Shifrlangan ustun bo'yicha qidirib bo'lmaydi (IV tasodifiy).
   */
  @Column({ type: 'varchar', length: 64 })
  tokenFingerprint: string;

  /** Ko'rsatish uchun maskalangan raqam — `860006******6311`. */
  @Column({ type: 'varchar', length: 32 })
  maskedNumber: string;

  /** Amal qilish muddati — Payme bergan ko'rinishda (`03/99`). */
  @Column({ type: 'varchar', length: 8 })
  expire: string;

  /**
   * Keyingi to'lovlar uchun ruxsat (Payme `recurrent`). `false` bo'lsa
   * avto-yangilash bu karta bilan ishlamaydi.
   */
  @Column({ type: 'boolean', default: true })
  isRecurrent: boolean;

  /** Standart karta — avto-yangilash va bir bosishli to'lov shundan boshlaydi. */
  @Column({ type: 'boolean', default: false })
  isDefault: boolean;

  /** Oxirgi muvaffaqiyatli to'lov vaqti (diagnostika va ro'yxat tartibi). */
  @Column({ type: 'timestamptz', nullable: true })
  lastUsedAt: Date | null;
}
