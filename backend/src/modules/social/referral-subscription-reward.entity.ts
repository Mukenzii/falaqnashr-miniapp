import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Taklif qilganga berilgan obuna mukofoti (B11): har `friendsPerReward`
 * ta pulli do'st uchun bitta qator.
 *
 * `(inviter_id, milestone)` noyob — skaner parallel yoki qayta ishlasa
 * ham bitta bosqich uchun ikki marta obuna berilmaydi.
 */
@Entity('referral_subscription_rewards')
@Index('UQ_referral_subscription_rewards_milestone', ['inviterId', 'milestone'], {
  unique: true,
})
export class ReferralSubscriptionReward {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'inviter_id' })
  inviterId: string;

  /** 1, 2, 3… — nechanchi "5 ta do'st" bosqichi. */
  @Column({ type: 'int' })
  milestone: number;

  /** Berilgan paytdagi pulli do'stlar soni (audit uchun). */
  @Column({ type: 'int', name: 'paid_friends' })
  paidFriends: number;

  @Column({ type: 'int' })
  days: number;

  @Column({ type: 'uuid', name: 'subscription_id' })
  subscriptionId: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
