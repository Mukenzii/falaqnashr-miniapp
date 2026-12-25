import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { AdminWrappedService } from './admin-wrapped.service';
import { WRAPPED_QUEUE, WRAPPED_RECOMPUTE_JOB } from './social.constants';

/**
 * Yil yakunini qayta hisoblash — **alohida navbatda**.
 *
 * Butun bazani qayta hisoblash soatlab ketishi mumkin, worker
 * esa ishlarni ketma-ket bajaradi. Umumiy `social` navbatida
 * tursa, har 5 daqiqada ishlashi kerak bo'lgan yetkazib berish
 * skaneri va kechki davr yopish shu vaqt davomida to'xtab
 * turardi.
 */
@Processor(WRAPPED_QUEUE)
export class WrappedProcessor extends WorkerHost {
  constructor(private readonly admin: AdminWrappedService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === WRAPPED_RECOMPUTE_JOB) {
      // Holatni servisning o'zi yuritadi (`QUEUED → RUNNING →
      // IDLE/FAILED`), shuning uchun bu yerda `try` yo'q.
      await this.admin.run((job.data as { year: number }).year);
    }
  }
}
