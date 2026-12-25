import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '@modules/users/entities/user.entity';

/**
 * Hisoblangan yil yakuni (BACKEND_API.md §3.16).
 *
 * Statistika **keshlanadi**: har so'rovda butun yilni qayta
 * yig'ish (sessiyalar, kunlar, kitoblar, turkumlar) qimmat, yil
 * esa tugagandan keyin o'zgarmaydi. Dekabr oxiridagi cron uni
 * oldindan to'ldiradi; kesh bo'lmasa birinchi so'rov o'zi
 * hisoblaydi.
 */
@Entity('wrapped_reports')
// Nomi migratsiyadagi bilan **aynan bir xil**: aks holda
// `DB_SYNCHRONIZE=true` muhitda TypeORM uni o'chirib yuborar va
// persentil hisobi har so'rovda jadvalni to'liq skanerlardi.
@Index('IDX_wrapped_reports_year', ['year', 'minutes'])
export class WrappedReport {
  @PrimaryColumn({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @PrimaryColumn({ type: 'int' })
  year: number;

  /** Javobning raqamli qismi (`available` dan tashqari hammasi). */
  @Column({ type: 'jsonb' })
  payload: Record<string, unknown>;

  /** Yillik daqiqalar — persentil hisoblash uchun. */
  @Column({ type: 'int', default: 0 })
  minutes: number;

  @UpdateDateColumn({ type: 'timestamptz', name: 'computed_at' })
  computedAt: Date;
}
