import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Foydalanuvchi muallifni kuzatishi (BACKEND_API.md §3.23).
 *
 * `BaseEntity` dan voris olmaydi: tahrirlanadigan maydoni yo'q va
 * "kuzatishni bekor qilish" — qatorni butunlay o'chirish, soft-delete
 * emas (aks holda qayta kuzatganda eski qator xalaqit berardi).
 */
@Entity('author_follows')
// Nomlar migratsiyadagi bilan AYNAN bir xil: aks holda
// `DB_SYNCHRONIZE=true` muhitda o'sha ustunlar ustida ikkinchi,
// takroriy indeks yaratilardi va `migration:generate` mavjud
// indeks uchun yangi DDL chiqarib yurardi.
@Index('UQ_author_follows_user_author', ['userId', 'authorId'], { unique: true })
@Index('IDX_author_follows_author', ['authorId'])
export class AuthorFollow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @Column({ type: 'uuid', name: 'author_id' })
  authorId: string;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
