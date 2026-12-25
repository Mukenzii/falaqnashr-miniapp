import { Column, Entity, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import { RevokeReason } from '../revoke-reason.enum';

/**
 * Refresh token'lar DB'da hashlangan holda saqlanadi (plaintext emas).
 * Bu rotation, revoke (logout) va qurilma bo'yicha sessiya nazoratini beradi.
 */
@Entity('refresh_tokens')
export class RefreshToken extends BaseEntity {
  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  /**
   * Refresh token'ning `jti` claim'i — sessiyaning aniq identifikatori.
   * Rotatsiya shu ustun bo'yicha ishlaydi (aniq qator bekor qilinadi).
   * `null` — migratsiyadan oldin berilgan eski tokenlar.
   */
  @Index()
  @Column({ type: 'uuid', nullable: true })
  jti: string | null;

  /**
   * Refresh token'ning bcrypt hashi — qo'shimcha tekshiruv.
   * DIQQAT: bcrypt kirishni 72 baytda kesadi, JWT esa undan uzun va bir
   * foydalanuvchining tokenlari birinchi 72 baytda bir xil bo'ladi. Shuning
   * uchun bu **qidiruv kaliti emas** — qidiruv `jti` bo'yicha ketadi.
   */
  @Column({ type: 'varchar' })
  tokenHash: string;

  /** Qaysi qurilmaga tegishli — klient bergan barqaror identifikator (Device.deviceId bilan bir xil). */
  @Column({ type: 'varchar', length: 200, nullable: true })
  deviceId: string | null;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  /**
   * Bekor qilish sababi — klientga tushuntirish uchun (`SESSION_REPLACED`).
   * `null` — hali bekor qilinmagan yoki sabab yozilmagan eski yozuv.
   */
  @Column({ type: 'varchar', length: 20, nullable: true })
  revokedReason: RevokeReason | null;
}
