import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Job } from 'bullmq';
import { Repository } from 'typeorm';
import { NotificationTemplateService } from '@modules/notifications/notification-template.service';
import { BookRequest } from './book-request.entity';
import {
  BOOK_REQUEST_NOTIFY_JOB,
  BOOK_REQUESTS_QUEUE,
  BookRequestNotifyJob,
} from './book-requests.constants';

/** Bitta partiyada o'qiladigan so'raganlar soni. */
const BATCH = 500;

/**
 * "So'ragan kitobingiz chiqdi" xabarlari (`moderation.md` §5.3).
 *
 * Fon ishi: guruhda minglab so'ragan bo'lishi mumkin va har
 * xabar bir nechta so'rov qiladi. Admin so'rovi ichida
 * yuborilsa, u minutlab ketardi.
 */
@Processor(BOOK_REQUESTS_QUEUE)
export class BookRequestsProcessor extends WorkerHost {
  private readonly logger = new Logger(BookRequestsProcessor.name);

  constructor(
    @InjectRepository(BookRequest)
    private readonly requests: Repository<BookRequest>,
    private readonly templates: NotificationTemplateService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== BOOK_REQUEST_NOTIFY_JOB) return;

    const { groupId, bookId, bookTitle } = job.data as BookRequestNotifyJob;
    let sent = 0;
    let after = 0;

    for (;;) {
      const rows: { user_id: string }[] = await this.requests.query(
        `SELECT DISTINCT user_id
           FROM book_requests
          WHERE group_id = $1::uuid
          ORDER BY user_id
          LIMIT $2 OFFSET $3`,
        [groupId, BATCH, after],
      );
      if (!rows.length) break;

      for (const row of rows) {
        // Bitta foydalanuvchining xatosi qolganlarini
        // to'xtatmasin: xabar yon oqim.
        const result = await this.templates.send('BOOK_REQUEST_FULFILLED', row.user_id, {
          bookTitle,
          bookId,
        });
        if (result.sent) sent += 1;
      }
      after += rows.length;
      if (rows.length < BATCH) break;
    }

    this.logger.log(`Kitob so'rovi xabari: ${sent} foydalanuvchiga yuborildi (${groupId}).`);
  }
}
