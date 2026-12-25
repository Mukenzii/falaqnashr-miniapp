import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from '@modules/users/entities/user.entity';

/**
 * Foydalanuvchiga berilgan nishon (BACKEND_API.md §3.7).
 *
 * Kalit — `(user_id, code)`: nishon bir marta beriladi va qayta
 * olinmaydi. Kod sozlamadagi ta'rifga ishora qiladi, FK emas:
 * admin ta'rifni arxivlasa (`isActive: false`) ham berilgan nishon
 * foydalanuvchida qoladi (katalog qoidasi, gamification-catalog.md
 * §1) — FK bo'lsa uni o'chirib bo'lmas yoki yozuv yo'qolardi.
 *
 * `rarityPercent` bu yerda saqlanmaydi: u nishonning o'ziga tegishli
 * (necha foiz foydalanuvchida bor) va kunlik cron bilan
 * hisoblanadi.
 */
@Entity('user_badges')
export class UserBadge {
  @PrimaryColumn({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @PrimaryColumn({ type: 'varchar', length: 64 })
  code: string;

  /**
   * Ochilgan vaqt — ilova `unlockedAt` sifatida ko'rsatadi.
   *
   * `null` — operator nishonni olib qo'ygan (§2.7). Qator
   * saqlanadi: o'chirilsa qoida bo'yicha qayta ochilar va
   * yong'oq kaliti allaqachon band bo'lgani uchun `0` yozilib
   * qolardi.
   */
  @Index('idx_user_badges_unlocked_at')
  @Column({ type: 'timestamptz', name: 'unlocked_at', nullable: true, default: () => 'now()' })
  unlockedAt: Date | null;

  /**
   * Nishon qanday berilgan.
   *
   * `ADMIN` — operator qo'lda bergan: unda `rewardAcorns`
   * avtomatik berilmaydi (moderation.md §2.7), ya'ni panel
   * ikkisini ajratib ko'rsatishi kerak.
   */
  @Column({ type: 'varchar', length: 16, default: 'RULE' })
  source: 'RULE' | 'ADMIN' | 'PRIZE';

  /** Berilgan yong'oq — ta'rif keyin o'zgarsa ham tarix saqlanadi. */
  @Column({ type: 'int', name: 'reward_acorns', default: 0 })
  rewardAcorns: number;
}
