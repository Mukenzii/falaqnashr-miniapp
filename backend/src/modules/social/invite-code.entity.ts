import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
} from 'typeorm';
import { User } from '@modules/users/entities/user.entity';

/**
 * Foydalanuvchining doimiy taklif kodi (BACKEND_API.md §3.13).
 *
 * Har foydalanuvchida **bitta** kod: havola bir marta ulashilgandan
 * keyin ham ishlashi kerak, ya'ni har `POST /me/invites` da yangi
 * kod berib bo'lmaydi.
 */
@Entity('invite_codes')
export class InviteCode {
  @PrimaryColumn({ type: 'uuid', name: 'user_id' })
  userId: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Index('UQ_invite_codes_code', { unique: true })
  @Column({ type: 'varchar', length: 16 })
  code: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
