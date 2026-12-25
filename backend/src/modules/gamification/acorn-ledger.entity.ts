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
import { AcornCode } from './acorn-code.enum';
import { DayKey } from './day-key';

/**
 * Yong'oq ledgeri (BACKEND_API.md §3.5) — **haqiqat manbai**.
 *
 * Yozuv hech qachon o'zgartirilmaydi va o'chirilmaydi: bekor qilish
 * ham teskari yozuv bilan bo'ladi (`SESSION_REVERSAL`, `reversesId`).
 * Shuning uchun `BaseEntity` dan voris olmaydi — tahrir va
 * soft-delete ma'nosiz.
 *
 * `userGamification.acornsTotal` — shu jadvalning yig'indisi uchun
 * kesh; ikkalasi **har doim bitta tranzaksiyada** yangilanadi.
 */
@Entity('acorn_ledger')
// Nomlar migratsiyadagi bilan aynan bir xil: aks holda
// `DB_SYNCHRONIZE=true` muhitda takroriy indeks yaratilardi.
@Index('IDX_acorn_ledger_user_created', ['userId', 'createdAt'])
@Index('IDX_acorn_ledger_user_code_day', ['userId', 'code', 'dayKey'])
@Index('IDX_acorn_ledger_session', ['sessionId'])
export class AcornLedger {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  /**
   * Bog'lanish entity darajasida ham e'lon qilinadi: faqat
   * migratsiyada bo'lsa, `DB_SYNCHRONIZE=true` muhitda TypeORM uni
   * "ortiqcha" deb o'chirib yuborardi va dev sxemasi prod'dan
   * ajralib ketardi.
   */
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'varchar', length: 32 })
  code: AcornCode;

  /** Musbat — berildi, manfiy — qaytarildi. */
  @Column({ type: 'int' })
  amount: number;

  /**
   * Takrorlanmas kalit (§4.5): `BOOK:{userId}:{bookId}`,
   * `CH:{userId}:{editionId}:{chapterIndex}` va h.k.
   *
   * Shu bilan bir hodisa — bir yozuv: qayta yuborilgan heartbeat,
   * oflayn batch yoki takroriy `end` qo'shimcha yong'oq bermaydi.
   */
  @Index('UQ_acorn_ledger_idempotency_key', { unique: true })
  @Column({ type: 'varchar', length: 200, name: 'idempotency_key' })
  idempotencyKey: string;

  /**
   * Kun kaliti (03:00 chegarasi) — kunlik chegaralarni tekshirish va
   * hisobotlar uchun. Yozuv paytida hisoblanadi, chunki oflayn
   * hodisa o'z `occurredAt` iga tegishli kunga yozilishi kerak (§4.6).
   */
  @Column({ type: 'date', name: 'day_key' })
  dayKey: DayKey;

  /** Reyting ballariga kiradimi (§3.14). */
  @Column({ type: 'boolean', name: 'counts_for_leaderboard', default: true })
  countsForLeaderboard: boolean;

  /** Qaysi sessiyadan kelgani — anti-cheat bekor qilishi uchun. */
  @Column({ type: 'uuid', nullable: true, name: 'session_id' })
  sessionId: string | null;

  /** Teskari yozuvda — bekor qilinayotgan yozuv. */
  @Index('idx_acorn_ledger_reverses', { where: 'reverses_id IS NOT NULL' })
  @Column({ type: 'uuid', nullable: true, name: 'reverses_id' })
  reversesId: string | null;

  @ManyToOne(() => AcornLedger, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reverses_id' })
  reverses?: AcornLedger | null;

  /** Qo'shimcha kontekst: `bookId`, `badgeCode`, admin sababi va h.k. */
  @Column({ type: 'jsonb', nullable: true })
  meta: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
