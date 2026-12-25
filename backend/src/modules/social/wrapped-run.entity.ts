import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** Qayta hisoblash holati (`social.md` §11.1). */
export enum WrappedRunState {
  IDLE = 'IDLE',
  QUEUED = 'QUEUED',
  RUNNING = 'RUNNING',
  FAILED = 'FAILED',
}

/**
 * Yil yakunini qayta hisoblash yurishi (§11).
 *
 * Yil — birlamchi kalit: bir yil uchun bir vaqtda bitta yurish.
 * Holat bazada saqlanadi, chunki panel uni tugma bosilgandan
 * keyin so'rab turadi va jarayon qayta ishga tushsa ham javob
 * yo'qolmasligi kerak.
 */
@Entity('wrapped_runs')
export class WrappedRun {
  @PrimaryColumn({ type: 'int' })
  year: number;

  @Column({ type: 'varchar', length: 16, default: WrappedRunState.IDLE })
  state: WrappedRunState;

  @Column({ type: 'timestamptz', name: 'last_run_at', nullable: true })
  lastRunAt: Date | null;

  /** Qo'lda ishga tushirgan admin; cron bo'lsa `null`. */
  @Column({ type: 'uuid', name: 'last_run_by', nullable: true })
  lastRunBy: string | null;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
