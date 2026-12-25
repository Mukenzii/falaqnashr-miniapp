import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { ContentLocale } from '@common/localization';
import { AuthProvider, Role } from '@common/enums';
import { Gender } from '../survey/gender.enum';

@Entity('users')
export class User extends BaseEntity {
  // Faqat FAOL (o'chirilmagan) qatorlar orasida unikal — account o'chirilgach
  // o'sha telefon/email qayta ro'yxatdan o'tishda conflict bermaydi.
  @Index({ unique: true, where: '"phone" IS NOT NULL AND "deleted_at" IS NULL' })
  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  /** Telefon OTP orqali tasdiqlangan vaqt (null bo'lsa — tasdiqlanmagan). */
  @Column({ type: 'timestamptz', nullable: true })
  phoneVerifiedAt: Date | null;

  /** OAuth (Google/Apple) bergan email — ixtiyoriy. */
  @Index({ unique: true, where: '"email" IS NOT NULL AND "deleted_at" IS NULL' })
  @Column({ type: 'varchar', length: 160, nullable: true })
  email: string | null;

  /**
   * Parol hash'i (bcrypt) — faqat admin akkauntlar (email+parol login) uchun.
   * Oddiy foydalanuvchilar OTP/OAuth bilan kiradi — bu maydon null.
   * `select: false` — tasodifan javobga chiqib ketmasligi uchun.
   */
  @Column({ type: 'varchar', nullable: true, select: false })
  passwordHash: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  fullName: string | null;

  /** Profil rasmi (R2'da saqlanadi, ommaviy URL). */
  @Column({ type: 'varchar', nullable: true })
  avatarUrl: string | null;

  @Column({ type: 'enum', enum: AuthProvider, default: AuthProvider.PHONE })
  authProvider: AuthProvider;

  /** Google sub (OAuth provider'dagi unikal id). */
  @Index({ unique: true, where: '"googleId" IS NOT NULL AND "deleted_at" IS NULL' })
  @Column({ type: 'varchar', nullable: true })
  googleId: string | null;

  /** Apple sub (OAuth provider'dagi unikal id). */
  @Index({ unique: true, where: '"appleId" IS NOT NULL AND "deleted_at" IS NULL' })
  @Column({ type: 'varchar', nullable: true })
  appleId: string | null;

  /**
   * Telegram user id (from Mini App `initData`, signature verified).
   * A string: the id can be up to 52 bits.
   */
  @Index('IDX_users_telegram_id', {
    unique: true,
    where: '"telegram_id" IS NOT NULL AND "deleted_at" IS NULL',
  })
  @Column({ type: 'varchar', length: 20, name: 'telegram_id', nullable: true })
  telegramId: string | null;

  @Column({ type: 'enum', enum: Role, default: Role.USER })
  role: Role;

  /**
   * Foydalanuvchining afzal tili (push bildirishnoma serverда yuborilganда
   * ishlatiladi). Login'da `x-lang`'dan o'rnatiladi, profil orqali yangilanadi.
   */
  @Column({ type: 'varchar', length: 10, default: 'uz' })
  language: ContentLocale;

  /**
   * Viloyat — ISO 3166-2:UZ kodi (Qaror Q6). Ro'yxat `regions`
   * sozlamasida, shuning uchun FK emas.
   *
   * Faqat **kod** saqlanadi: nom sozlamada o'zgarishi mumkin va
   * profil har safar joriy nomni ko'rsatishi kerak. Snapshot
   * faqat yetkazib berish yozuvida bo'ladi — u chop etilgan
   * yorliqqa bog'liq.
   */
  @Column({ type: 'varchar', length: 8, name: 'region_code', nullable: true })
  regionCode: string | null;

  /**
   * Qayerdan kelgani — kampaniya havolasidagi kod
   * (`?manba=instagram-dekabr`, `traffic_sources.code`).
   *
   * Faqat **ro'yxatdan o'tishda** yoziladi va keyin o'zgarmaydi:
   * foydalanuvchi boshqa havola bilan qayta kirsa ham birinchi manba
   * qolishi kerak, aks holda marketing hisobotida bitta odam ikki
   * kampaniyaga yozilardi.
   *
   * FK emas — `region_code` bilan bir xil sabab: katalogdan
   * o'chirilgan kampaniyadan kelgan odamlar hisobotda qolishi kerak.
   */
  @Index('IDX_users_source_code', { where: 'source_code IS NOT NULL' })
  @Column({ type: 'varchar', length: 32, name: 'source_code', nullable: true })
  sourceCode: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  // ── Ro'yxatdan keyingi so'rovnoma (B12) ─────────────────────────
  // Hammasi ixtiyoriy: foydalanuvchi javob bermasligi mumkin.
  // Viloyat/shahar — yuqoridagi `regionCode`.

  /** Tug'ilgan yil — yosh guruhi hisoboti uchun; to'liq sana so'ralmaydi. */
  @Column({ type: 'smallint', name: 'birth_year', nullable: true })
  birthYear: number | null;

  @Column({ type: 'varchar', length: 8, nullable: true })
  gender: Gender | null;

  /**
   * "Qayerdan eshitdingiz?" — `survey` sozlamasidagi variant kodi.
   * `sourceCode` dan farqi: u havoladan **avtomatik** yoziladi,
   * bu esa odamning **o'z javobi** (havolasiz kelganlar ham).
   */
  @Column({ type: 'varchar', length: 32, name: 'heard_from', nullable: true })
  heardFrom: string | null;

  /**
   * So'rovnoma yuborilgan (yoki o'tkazib yuborilgan) payt. `null` —
   * ilova so'rovnomani ko'rsatadi.
   */
  @Column({ type: 'timestamptz', name: 'survey_completed_at', nullable: true })
  surveyCompletedAt: Date | null;
}
