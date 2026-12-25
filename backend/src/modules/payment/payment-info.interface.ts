/**
 * To'lov provayderi (Payme) uchun buyurtma ma'lumoti — Purchase va
 * UserSubscription bir xil shaklga keltiradi. `status` string sifatida
 * (har ikkala enum ham string qiymatli). Fiskalizatsiya maydonlari (mxik/
 * package/vat) bo'sh bo'lsa `.env` global default ishlatiladi.
 */
export interface PaymentInfo {
  userId: string;
  /** Buyurtma summasi — so'mda. */
  amountSom: number;
  /** Buyurtma holati (PurchaseStatus yoki SubscriptionStatus qiymati). */
  status: string;
  /** Mahsulot nomi (soliq cheki `detail.items[].title`). */
  title: string;
  /** MXIK/ИКПУ kodi yoki null (global defaultga tushadi). */
  mxikCode: string | null;
  /** O'lchov birligi package_code yoki null. */
  packageCode: string | null;
  /** QQS foizi yoki null. */
  vatPercent: number | null;
}
