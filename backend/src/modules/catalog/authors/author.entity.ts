import { Column, Entity } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { LocalizedText } from '@common/localization';

/**
 * Kitob muallifi. Ism va biografiya ko'p tilli (uz-lotin/uz-kirill, kelajakda
 * ru/en) — JSONB sifatida saqlanadi.
 */
@Entity('authors')
export class Author extends BaseEntity {
  @Column({ type: 'jsonb' })
  name: LocalizedText;

  @Column({ type: 'jsonb', nullable: true })
  bio: LocalizedText | null;

  /** Muallif rasmi (R2 storage — keyingi bosqich). */
  @Column({ type: 'varchar', nullable: true })
  photoUrl: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
