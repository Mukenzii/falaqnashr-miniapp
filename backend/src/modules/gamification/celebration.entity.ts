import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '@modules/users/entities/user.entity';
import { CelebrationDisplay, CelebrationType } from './celebration.enum';

/**
 * Bayram hodisasi (BACKEND_API.md §3.10).
 *
 * Nega jadvalda: ilova hodisani darhol javobdan oladi, lekin o'chib
 * qolsa (yoki oflayn bo'lsa) keyingi ochilishda `GET /me/celebrations`
 * dan olishi kerak. `ackedAt` — ko'rsatilgani: ack qilingani qayta
 * kelmaydi.
 *
 * `idempotencyKey` unikal: bitta hodisa (masalan "bugungi maqsad
 * bajarildi") ikki marta yozilmaydi, hatto parallel heartbeat'larda
 * ham.
 */
@Entity('celebrations')
@Index(['userId', 'ackedAt'])
export class Celebration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'enum', enum: CelebrationType })
  type: CelebrationType;

  @Column({ type: 'enum', enum: CelebrationDisplay })
  display: CelebrationDisplay;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  payload: Record<string, unknown>;

  /** MODAL'lar ketma-ketligi (§3.10) — kichikdan kattaga. */
  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'varchar', length: 200, name: 'idempotency_key', unique: true })
  idempotencyKey: string;

  @Column({ type: 'timestamptz', name: 'acked_at', nullable: true })
  ackedAt: Date | null;

  /**
   * Bildirishnoma yuborilgan vaqt (mobil feedback #9, D9-6).
   *
   * Nega qatorda: hodisa tranzaksiya ichida yoziladi, bildirishnoma
   * esa FCM ga chiqadi va o'z yozuvlarini qiladi — uni o'sha
   * tranzaksiyada yuborish o'qish heartbeat'ini sekinlashtirar va
   * rollback bo'lganda **bo'lmagan yutuq** haqida push ketardi.
   * Shuning uchun bu ustun kichik outbox: skaner `NULL` qatorlarni
   * oladi va yuborganidan keyin to'ldiradi.
   *
   * Bildirishnoma kerak bo'lmagan turlarda (`GOAL_REACHED`,
   * `BOOK_FINISHED`) **yozilishi bilanoq** to'ldiriladi, aks holda
   * ular skaner indeksida abadiy qolib ketardi.
   */
  @Column({ type: 'timestamptz', name: 'notified_at', nullable: true })
  notifiedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
