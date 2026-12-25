import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { ActivitySession } from './activity-session.entity';
import { User } from '@modules/users/entities/user.entity';

/**
 * Hisobga olingan vaqt oraliqlari.
 *
 * Nega alohida jadval: "intervallar bir-birini qoplasa — bir marta
 * hisoblanadi" (§4.4) qoidasi **foydalanuvchi** bo'yicha ishlaydi,
 * sessiya bo'yicha emas. Telefonda audio tinglab, planshetda o'sha
 * daqiqada kitob o'qigan odam ikki baravar vaqt olmasligi kerak,
 * holbuki bu ikki alohida sessiya. Shuning uchun qabul qilingan har
 * oraliq shu yerga yoziladi va keyingi heartbeat undan ayiriladi.
 */
@Entity('activity_intervals')
@Index(['userId', 'toAt'])
// Bob qoplami `user_id` bo'yicha filtrlab `chapter_index` bo'yicha
// guruhlaydi. Entity'da e'lon qilinishi shart: `DB_SYNCHRONIZE=true`
// bo'lgan dev muhitida e'lon qilinmagan indeks o'chirib yuboriladi.
@Index(['userId', 'chapterIndex'])
export class ActivityInterval {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'uuid', name: 'session_id' })
  sessionId: string;

  @ManyToOne(() => ActivitySession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session?: ActivitySession;

  @Column({ type: 'timestamptz', name: 'from_at' })
  fromAt: Date;

  @Column({ type: 'timestamptz', name: 'to_at' })
  toAt: Date;

  /**
   * Oraliq qaysi bobda o'tgani (0 dan, §3.18).
   *
   * Bob tugaganini tasdiqlash shu yig'indiga tayanadi: ilovaning
   * "bob tugadi" xabari faqat maslahat (§4.3).
   */
  @Column({ type: 'int', name: 'chapter_index', nullable: true })
  chapterIndex: number | null;

  /**
   * Shu oraliqda iste'mol qilingan **kontent** soniyalari.
   *
   * Devor vaqtidan farq qiladi: 2× tezlikda tinglaganda bir
   * soniyada ikki soniyalik audio iste'mol qilinadi. E-kitob uchun
   * ikkisi teng. Bob qoplami aynan shu ustundan hisoblanadi —
   * aks holda tezlashtirib tinglagan odamga bobning yarmi emas,
   * choragi yetib qolardi.
   */
  @Column({ type: 'int', name: 'content_seconds', nullable: true })
  contentSeconds: number | null;
}
