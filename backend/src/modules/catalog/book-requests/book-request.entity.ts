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
import { BookRequestGroup } from './book-request-group.entity';

/** Bitta foydalanuvchining so'rovi (`moderation.md` §5). */
@Entity('book_requests')
@Index('IDX_book_requests_group', ['groupId', 'createdAt'])
export class BookRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'group_id' })
  groupId: string;

  @ManyToOne(() => BookRequestGroup, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'group_id' })
  group?: BookRequestGroup;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  /** Foydalanuvchi yozgan asl matn. */
  @Column({ type: 'varchar', length: 200 })
  query: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
