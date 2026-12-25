import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import { Book } from '@modules/catalog/books/book.entity';

/**
 * Offline kirish litsenziyasi — (foydalanuvchi, kitob, qurilma) bo'yicha bitta.
 * `expiresAt` (30 kun) ichida ilova internetsiz o'qiy/tinglay oladi; tugagach
 * qayta delivery so'rab yangilanadi. Kontent kaliti (DEK) bazada saqlanmaydi —
 * har delivery'da qurilma ochiq kaliti bilan o'ralib beriladi (RSA-OAEP).
 */
@Entity('licenses')
@Index(['userId', 'bookId', 'deviceId'], { unique: true })
export class License extends BaseEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => Book, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'bookId' })
  book: Book;

  @Column({ type: 'uuid' })
  bookId: string;

  /** Qurilma identifikatori (Device.deviceId). */
  @Column({ type: 'varchar', length: 200 })
  deviceId: string;

  /** Litsenziya muddati — shu vaqtgacha offline kirish amal qiladi. */
  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  /** Oxirgi delivery vaqti (audit). */
  @Column({ type: 'timestamptz', nullable: true })
  lastIssuedAt: Date | null;
}
