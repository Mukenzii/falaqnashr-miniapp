import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import { DevicePlatform } from './device-platform.enum';

/**
 * Foydalanuvchining ro'yxatga olingan qurilmasi (TZ 1-bosqich: device
 * registration). `publicKey` envelope-shifrlashda master kalitni o'rash uchun;
 * `fcmToken` FCM push uchun. License har qurilma uchun alohida (keyingi bosqich).
 */
@Entity('devices')
@Index(['userId', 'deviceId'], { unique: true })
export class Device extends BaseEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ type: 'uuid' })
  userId: string;

  /** Klient bergan barqaror qurilma identifikatori. */
  @Column({ type: 'varchar', length: 200 })
  deviceId: string;

  /** Envelope-shifrlash uchun qurilma public key'i (PEM/base64). */
  @Column({ type: 'text', nullable: true })
  publicKey: string | null;

  @Column({ type: 'enum', enum: DevicePlatform, nullable: true })
  platform: DevicePlatform | null;

  /** FCM push tokeni. */
  @Column({ type: 'varchar', nullable: true })
  fcmToken: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  /** Qurilma modeli ("iPhone 13", "Samsung A52") — qurilmalar ro'yxatida (B9). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  model: string | null;
}
