import { LocalizedText } from '@common/localization';

/**
 * To'lov usullari (`commerce-notifications-support.md` §3).
 *
 * Qaror §4.9 / Q12: **faqat Payme**. Octobank qatori ro'yxatda
 * turadi, lekin `isEnabled: false` — integratsiyasi yo'q
 * provayderni yoqishga server ruxsat bermaydi (400).
 *
 * `app-config.payments` ga faqat yoqilganlari, `sortOrder` bo'yicha
 * va `pick(code, name, iconUrl, supportsAutoRenew)` bilan tushadi.
 *
 * `supportsAutoRenew` — **`PAYME` uchun `true`** (qaror 2026-11-05):
 * Payme Subscribe API orqali karta saqlanadi va obuna avtomatik
 * yangilanadi. Ilgari Q12 bo'yicha avto-yangilash yo'q edi.
 * `OCTOBANK` da `false` — integratsiyasi ham yo'q.
 *
 * Merchant ID va secret **bu yerda saqlanmaydi** — ular muhit
 * o'zgaruvchilari.
 */

interface PaymentMethod {
  readonly code: 'PAYME' | 'OCTOBANK';
  readonly name: LocalizedText;
  /** `''` — ilova o'z ikonkasini chizadi. */
  readonly iconUrl: string;
  readonly isEnabled: boolean;
  readonly sortOrder: number;
  readonly supportsAutoRenew: boolean;
}

export interface PaymentMethodsSettings {
  readonly methods: readonly PaymentMethod[];
  readonly defaultMethod: string;
}

export const PAYMENT_METHODS_DEFAULT: PaymentMethodsSettings = {
  methods: [
    {
      code: 'PAYME',
      // Brend nomi — transliteratsiya qilinmaydi.
      name: { uz: 'Payme', 'uz-Cyrl': 'Payme', ru: 'Payme', en: 'Payme' },
      iconUrl: '',
      isEnabled: true,
      sortOrder: 0,
      supportsAutoRenew: true,
    },
    {
      code: 'OCTOBANK',
      name: { uz: 'Octobank', 'uz-Cyrl': 'Octobank', ru: 'Octobank', en: 'Octobank' },
      iconUrl: '',
      isEnabled: false,
      sortOrder: 1,
      supportsAutoRenew: false,
    },
  ],
  defaultMethod: 'PAYME',
};
