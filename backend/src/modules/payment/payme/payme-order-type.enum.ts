/**
 * Payme `account.type` qiymatlari — qaysi buyurtma turi to'lanayotganini
 * bildiradi. Payme kabinetida `type` account maydoni shu qiymatlarni oladi.
 * - BOOK          — bir martalik kitob xaridi (`Purchase`)
 * - SUBSCRIPTION  — obuna (`UserSubscription`)
 * - GIFT          — sovg'a obunasi (`SubscriptionGift`, B13)
 */
export enum PaymeOrderType {
  BOOK = 'book',
  SUBSCRIPTION = 'subscription',
  GIFT = 'gift',
}
