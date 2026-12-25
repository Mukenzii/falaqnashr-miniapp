import { Injectable, Logger } from '@nestjs/common';
import { toDayKey } from './day-key';
import { AcornCode } from './acorn-code.enum';
import { AcornLedgerService } from './acorn-ledger.service';
import { GamificationSettingsService } from './gamification-settings.service';

/** Idempotentlik kaliti — obuna id'si bo'yicha. */
export const subscriptionAcornsKey = (subscriptionId: string): string =>
  `SUB_PURCHASE:${subscriptionId}`;

/**
 * Obuna xaridi uchun yong'oq (§6).
 *
 * `earnRules.SUBSCRIPTION_PURCHASED` qoidasi (standart 100)
 * admin panelidan o'zgaradi, shuning uchun miqdor **qoidadan**
 * o'qiladi — ilova javobdagi sonni ko'rsatishi kerak, o'zida
 * yozib qo'ymasligi.
 */
@Injectable()
export class SubscriptionAcornsService {
  private readonly logger = new Logger(SubscriptionAcornsService.name);

  constructor(
    private readonly settings: GamificationSettingsService,
    private readonly ledger: AcornLedgerService,
  ) {}

  /** Beradi va berilgan miqdorni qaytaradi (takrorda 0). */
  async award(userId: string, subscriptionId: string): Promise<number> {
    const rule = (await this.settings.getEarnRules())[AcornCode.SUBSCRIPTION_PURCHASED];
    if (!rule) {
      this.logger.warn(`Qoida yo'q: ${AcornCode.SUBSCRIPTION_PURCHASED}`);
      return 0;
    }

    const result = await this.ledger.awardByRule(rule, {
      userId,
      idempotencyKey: subscriptionAcornsKey(subscriptionId),
      dayKey: toDayKey(new Date()),
      meta: { subscriptionId },
    });

    return result.awarded ? result.amount : 0;
  }
}
