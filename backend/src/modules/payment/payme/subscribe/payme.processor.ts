import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PaymePayService } from './payme-pay.service';
import { SubscriptionRenewalService } from './subscription-renewal.service';
import {
  PAYME_QUEUE,
  RECEIPT_POLL_JOB,
  RENEWAL_SCAN_JOB,
  ReceiptPollJobData,
} from './payme-subscribe.queue';

/**
 * Subscribe API fon ishlari:
 * - **chek holatini so'rash** — sug'urta: `receipts.pay` javobi
 *   yo'qolsa yoki chek oraliq holatda qolsa, pul yechilib buyurtma
 *   `PENDING` da qolib ketmasligi uchun;
 * - **kunlik yangilash skaneri** — muddati tugagan avtomatik
 *   obunalardan pul yechadi va eslatma yuboradi.
 */
@Processor(PAYME_QUEUE)
export class PaymeProcessor extends WorkerHost {
  private readonly logger = new Logger(PaymeProcessor.name);

  constructor(
    private readonly pay: PaymePayService,
    private readonly renewal: SubscriptionRenewalService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === RECEIPT_POLL_JOB) {
      const { receiptId } = job.data as ReceiptPollJobData;
      // Xato tashlansa BullMQ qayta uriniladi — chek oraliq holatda
      // qolgani aynan shu yo'l bilan kutiladi.
      await this.pay.settleByReceiptId(receiptId);
      return;
    }
    if (job.name === RENEWAL_SCAN_JOB) {
      await this.renewal.runDailyScan();
      return;
    }
    this.logger.warn(`Noma'lum ish: ${job.name}`);
  }
}
