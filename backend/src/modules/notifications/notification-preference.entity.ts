import { Column, Entity, Index, JoinColumn, OneToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import { NotificationType } from './notification-type.enum';

/**
 * Foydalanuvchining bildirishnoma sozlamalari. Yozuv bo'lmasa — hammasi yoqiq
 * (default). `disabledTypes`da turgan turlar yuborilmaydi (push ham, in-app ham).
 */
@Entity('notification_preferences')
export class NotificationPreference extends BaseEntity {
  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Index({ unique: true })
  @Column({ type: 'uuid' })
  userId: string;

  /** Global yoqish/o'chirish. `false` — hech qanday bildirishnoma (push+in-app). */
  @Column({ type: 'boolean', default: true })
  enabled: boolean;

  /** O'chirilgan bildirishnoma turlari (enabled=true bo'lganda amal qiladi). */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  disabledTypes: NotificationType[];
}
