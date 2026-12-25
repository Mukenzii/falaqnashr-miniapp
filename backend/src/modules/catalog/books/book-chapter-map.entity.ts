import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { ChapterMapRow } from './chapter-map.types';

/**
 * Kitobning bob ↔ bet ↔ audio moslik jadvali (content.md §7).
 *
 * Qatorlar **jsonb** da: `book_v2_meta` dan farqli o'laroq bu yerda
 * biror qatorga FK ham, unikal indeks ham, guruhlab sanash ham kerak
 * emas — jadval doim butunligicha o'qiladi va butunligicha almashadi.
 * Alohida qator-jadval faqat ortiqcha JOIN qo'shardi.
 */
@Entity('book_chapter_map')
export class BookChapterMap {
  @PrimaryColumn({ type: 'uuid', name: 'book_id' })
  bookId: string;

  @Column({ type: 'jsonb', default: () => `'[]'` })
  rows: ChapterMapRow[];

  /**
   * Har saqlashda oshadi. Ilova sinxron xaritasini keshlaydi va shu
   * raqam bo'yicha eskirganini biladi (BACKEND_API.md §3.19).
   */
  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
