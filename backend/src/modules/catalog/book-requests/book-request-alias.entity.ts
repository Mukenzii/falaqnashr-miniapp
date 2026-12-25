import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { BookRequestGroup } from './book-request-group.entity';

/**
 * Birlashtirilgan guruhning eski kaliti (`moderation.md` §5.4).
 *
 * Manba guruh o'chiriladi, lekin uning kaliti shu yerda asosiy
 * guruhga ishora qilib qoladi — aks holda o'sha yozilishdagi
 * keyingi so'rov yana yangi guruh yaratar va operator
 * birlashtirishni qayta-qayta takrorlardi.
 */
@Entity('book_request_aliases')
export class BookRequestAlias {
  @PrimaryColumn({ type: 'varchar', length: 200 })
  key: string;

  @Column({ type: 'uuid', name: 'group_id' })
  groupId: string;

  @ManyToOne(() => BookRequestGroup, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'group_id' })
  group?: BookRequestGroup;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
