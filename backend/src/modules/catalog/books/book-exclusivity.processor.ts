import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import {
  BookExclusivityService,
  CATALOG_QUEUE,
  MOVE_TO_SUBSCRIPTION_JOB,
} from './book-exclusivity.service';

/** Katalog navbati: eksklyuziv kitoblarni obunaga o'tkazish (B6). */
@Processor(CATALOG_QUEUE)
export class BookExclusivityProcessor extends WorkerHost {
  private readonly logger = new Logger(BookExclusivityProcessor.name);

  constructor(private readonly exclusivity: BookExclusivityService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== MOVE_TO_SUBSCRIPTION_JOB) {
      this.logger.warn(`Noma'lum ish nomi: ${job.name}`);
      return;
    }
    await this.exclusivity.moveDueToSubscription();
  }
}
