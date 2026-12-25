import { EntityManager, SelectQueryBuilder } from 'typeorm';
import { SubscriptionGift } from './subscription-gift.entity';
import { GiftStatus } from './gift-status.enum';

/**
 * Sovg'a obunasi tushumi (B13) — hisobotlar uchun.
 *
 * Pul sovg'a **xaridida** olinadi, oluvchining obuna qatorida esa
 * `amount: 0` (`source: REWARD`), shuning uchun obuna jadvalidagi
 * tushum so'rovlari sovg'ani ko'rmaydi. To'langan (`PAID`) va qabul
 * qilingan (`REDEEMED`) sovg'alar sanaladi; qaytarilgani (`REFUNDED`)
 * — yo'q. Sana — `paid_at`.
 */
export const PAID_GIFT_STATUSES = [GiftStatus.PAID, GiftStatus.REDEEMED];

export function paidGiftsQuery(
  manager: EntityManager,
  alias = 'g',
): SelectQueryBuilder<SubscriptionGift> {
  return manager
    .createQueryBuilder(SubscriptionGift, alias)
    .withDeleted()
    .where(`${alias}.status IN (:...giftStatuses)`, { giftStatuses: PAID_GIFT_STATUSES });
}
