import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { PurchaseStatus } from './purchase-status.enum';
import { PurchaseFormat } from '@modules/catalog/books/purchase-format.enum';

/**
 * Kitobni bir martalik sotib olish (abadiy egalik). `PURCHASE` modelидаги
 * kitoblar uchun. Narx xarid paytidagi qiymatda saqlanadi (keyin o'zgarsa ham).
 */
@Entity('purchases')
@Index(['userId', 'bookId'])
@Index(['userId', 'status'])
export class Purchase extends BaseEntity {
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

  /** Xarid summasi — UZS, butun som (kitob narxining snapshot'i). */
  @Column({ type: 'int' })
  amount: number;

  @Column({ type: 'enum', enum: PurchaseStatus, default: PurchaseStatus.PENDING })
  status: PurchaseStatus;

  /**
   * Qaysi format sotib olingan (B5): `EBOOK | AUDIO | BOTH`.
   *
   * `null` — B5 dan oldingi xarid: **ikkala formatni** ochadi (qaror
   * 2026-12-12). Ustun shuning uchun nullable — eski qatorlarni
   * `BOTH` ga yangilash shart emas, ma'nosi bir xil. Kirish qoidasi —
   * `purchaseCovers`.
   */
  @Column({ type: 'varchar', length: 8, nullable: true })
  format: PurchaseFormat | null;

  /**
   * Qaysi promokod qo'llangani. `amount` allaqachon **chegirmadan
   * keyingi** summa (xarid qatori narxni o'zi saqlaydi), shuning
   * uchun obunadagi `chargeAmount` kabi alohida ustun kerak emas.
   */
  @Column({ type: 'uuid', name: 'promo_code_id', nullable: true })
  promoCodeId: string | null;

  /** To'lov provayderi (Octobank) tranzaksiya id'si. */
  @Column({ type: 'varchar', nullable: true })
  txnId: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  paidAt: Date | null;
}
