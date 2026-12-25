import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { CreateDateColumn, PrimaryGeneratedColumn } from 'typeorm';
import { User } from '@modules/users/entities/user.entity';

/**
 * O'zgarmas audit jurnali: kim, qachon, nimani, eski → yangi, nega
 * (ADMIN_API.md §1.7, moderation.md §6).
 *
 * `BaseEntity` dan voris olmaydi — jurnal yangilanmaydi va o'chirilmaydi,
 * shuning uchun `updated_at` / `deleted_at` ustunlari ortiqcha va chalg'ituvchi.
 */
@Entity('audit_logs')
@Index(['entityType', 'entityId', 'createdAt'])
@Index(['actorId', 'createdAt'])
@Index(['createdAt'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Amalni bajargan admin. `null` — tizim amali (cron, avto-moderatsiya). */
  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'actor_id' })
  actor: User | null;

  @Column({ type: 'uuid', name: 'actor_id', nullable: true })
  actorId: string | null;

  /** `UPDATE`, `ACORNS_ADJUST`, … — `AuditAction` kodlari. */
  @Column({ type: 'varchar', length: 40 })
  action: string;

  /** `SETTING`, `USER`, `REVIEW`, … — `AuditEntityType` kodlari. */
  @Column({ type: 'varchar', length: 40, name: 'entity_type' })
  entityType: string;

  /** Obyekt identifikatori (sozlamalarda — kalit nomi). */
  @Column({ type: 'varchar', length: 64, name: 'entity_id' })
  entityId: string;

  /** Odam o'qiydigan nom: sozlama nomi, kitob sarlavhasi va h.k. */
  @Column({ type: 'varchar', length: 200, name: 'entity_label', nullable: true })
  entityLabel: string | null;

  /** Amaldan oldingi to'liq qiymat (yaratishda `null`). */
  @Column({ type: 'jsonb', nullable: true })
  before: any;

  /** Amaldan keyingi to'liq qiymat (o'chirishda `null`). */
  @Column({ type: 'jsonb', nullable: true })
  after: any;

  /** Sabab — balansga yoki huquqqa ta'sir qiluvchi amallarda majburiy. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  reason: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip: string | null;

  @Column({ type: 'varchar', length: 500, name: 'user_agent', nullable: true })
  userAgent: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
