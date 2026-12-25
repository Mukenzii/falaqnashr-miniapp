import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '@modules/users/entities/user.entity';
import { InviteFlag, InviteStatus } from './invite.enum';

/**
 * Qabul qilingan taklif (BACKEND_API.md §3.13, social.md §10).
 *
 * Bir foydalanuvchi **bir marta** taklif qilinadi (`invitee_id`
 * noyob): kod qayta kiritilsa yangi qator ham, yangi mukofot ham
 * yaratilmaydi.
 */
@Entity('invites')
@Index('IDX_invites_inviter_created', ['inviterId', 'createdAt'])
@Index('IDX_invites_status', ['status'])
export class Invite {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Kod nusxasi: foydalanuvchi kodini o'zgartirsa ham tarix qolsin. */
  @Column({ type: 'varchar', length: 16 })
  code: string;

  @Column({ type: 'uuid', name: 'inviter_id' })
  inviterId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'inviter_id' })
  inviter?: User;

  @Index('UQ_invites_invitee', { unique: true })
  @Column({ type: 'uuid', name: 'invitee_id' })
  inviteeId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'invitee_id' })
  invitee?: User;

  @Column({ type: 'varchar', length: 16, default: InviteStatus.JOINED })
  status: InviteStatus;

  /** Do'stning jami valid daqiqasi — shart tekshirilgan paytdagi qiymat. */
  @Column({ type: 'int', name: 'invitee_minutes', default: 0 })
  inviteeMinutes: number;

  /**
   * Berilgan (yoki berilib, keyin qaytarilgan) miqdor;
   * `null` — mukofot berilmagan.
   */
  @Column({ type: 'int', name: 'reward_acorns', nullable: true })
  rewardAcorns: number | null;

  /** Do'stga berilgan bonus (`referral.inviteeBonusAcorns`). */
  @Column({ type: 'int', name: 'invitee_bonus_acorns', nullable: true })
  inviteeBonusAcorns: number | null;

  /**
   * Do'stga berilgan sinov obunasi (B11, `referral.subscriptionProgram`);
   * `null` — berilmagan (dastur o'chiq, hisob eski, obunasi bor edi).
   */
  @Column({ type: 'uuid', name: 'trial_subscription_id', nullable: true })
  trialSubscriptionId: string | null;

  /** Operator signallari (§12) — faqat kodlar, nomini panel qo'yadi. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  flags: InviteFlag[];

  /** Admin rad etish sababi. */
  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({ type: 'timestamptz', name: 'qualified_at', nullable: true })
  qualifiedAt: Date | null;

  @Column({ type: 'timestamptz', name: 'rewarded_at', nullable: true })
  rewardedAt: Date | null;

  @Column({ type: 'timestamptz', name: 'rejected_at', nullable: true })
  rejectedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
