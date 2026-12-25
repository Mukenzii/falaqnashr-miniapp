import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * `GET /search` chaqiruvlari jurnali (content.md §10).
 *
 * Nima uchun: adminka "mashhur so'rovlar" va "natija topilmagan
 * so'rovlar" ro'yxatini ko'rsatadi — ikkinchisi katalogda nima
 * yetishmayotganini aytadi.
 *
 * Maxfiylik: `userId` **faqat** unikal foydalanuvchilarni sanash
 * uchun saqlanadi va hech qachon javobga chiqmaydi (§10). Mehmon
 * so'rovida `null`.
 *
 * `BaseEntity` dan voris olmaydi: yozuv o'zgarmaydi va soft-delete
 * ma'nosiz.
 */
@Entity('search_queries')
@Index(['createdAt'])
@Index(['query'])
export class SearchQueryLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Normallashtirilgan so'rov — agregatsiya shu bo'yicha boradi. */
  @Column({ type: 'varchar', length: 200 })
  query: string;

  @Column({ type: 'int', name: 'result_count' })
  resultCount: number;

  @Column({ type: 'uuid', nullable: true, name: 'user_id' })
  userId: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;
}
