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
import { FriendshipSource } from './invite.enum';

/**
 * Do'stlik (BACKEND_API.md §3.13).
 *
 * **Ikki tomonlama — ikkita qator**: `(a→b)` va `(b→a)`. Bitta
 * qator va `OR` bilan o'qish ham mumkin edi, lekin do'stlar
 * reytingi har so'rovda shu ro'yxatni oladi va `user_id` bo'yicha
 * oddiy indeks `OR` dan ancha arzon. O'chirish esa ikkalasini
 * birga oladi (§3.13: `DELETE /me/friends/:userId`).
 */
@Entity('friendships')
@Index('UQ_friendships_pair', ['userId', 'friendId'], { unique: true })
export class Friendship {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'uuid', name: 'friend_id' })
  friendId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'friend_id' })
  friend?: User;

  @Column({ type: 'varchar', length: 16, default: FriendshipSource.INVITE })
  source: FriendshipSource;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
