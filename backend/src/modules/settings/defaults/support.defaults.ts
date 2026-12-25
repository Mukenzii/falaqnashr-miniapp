import { LocalizedText } from '@common/localization';

/**
 * Tokensiz `GET /settings` javobidagi ikki kalit
 * (`commerce-notifications-support.md` §2).
 *
 * `contacts` — v1 dan beri mavjud kalit, shakli o'zgarmaydi.
 * `support` — v2 ning "Yordam" sahifasi. Ikkalasi yonma-yon
 * yashaydi: ilova `support` da bo'sh maydonni ko'rsa
 * `contacts` ga qaytadi.
 *
 * Seed mavjud qiymatni **hech qachon qayta yozmaydi**, shuning
 * uchun prodda allaqachon to'ldirilgan `contacts` ga tegilmaydi.
 */

interface SocialLink {
  readonly name: LocalizedText;
  readonly link: string;
}

export interface ContactsSettings {
  readonly phones: readonly string[];
  readonly socials: readonly SocialLink[];
}

interface FaqItem {
  readonly question: LocalizedText;
  readonly answer: LocalizedText;
}

export interface SupportSettings {
  readonly phones: readonly string[];
  readonly email: string;
  readonly telegram: string;
  readonly instagram: string;
  readonly website: string;
  readonly workingHours: LocalizedText | null;
  readonly faq: readonly FaqItem[];
  readonly faqHidden: readonly (FaqItem & { position: number })[];
}

export const CONTACTS_DEFAULT: ContactsSettings = {
  phones: ['+998 99 011 66 06'],
  socials: [
    {
      name: {
        uz: 'Telegram kanal',
        'uz-Cyrl': 'Telegram канал',
        ru: 'Telegram канал',
        en: 'Telegram channel',
      },
      link: 'https://t.me/falaqnashr',
    },
    {
      name: { uz: 'Instagram', 'uz-Cyrl': 'Instagram', ru: 'Instagram', en: 'Instagram' },
      link: 'https://www.instagram.com/falaqnashr/',
    },
  ],
};

/**
 * `faq` va `faqHidden` **bo'sh** — dizaynda savol-javob matni yo'q
 * (hujjat §2.1 eslatmasi). Admin o'zi to'ldiradi; bo'sh ro'yxatda
 * ilova FAQ blokini umuman chizmaydi.
 */
export const SUPPORT_DEFAULT: SupportSettings = {
  phones: ['+998 99 011 66 06'],
  email: 'support@falaq.uz',
  telegram: 'https://t.me/falaqnashr',
  instagram: 'https://www.instagram.com/falaqnashr/',
  website: 'https://falaq.uz',
  workingHours: {
    uz: 'Du–Ju, 9:00–18:00',
    'uz-Cyrl': 'Ду–Жу, 9:00–18:00',
    ru: 'Пн–Пт, 9:00–18:00',
    en: 'Mon–Fri, 9:00–18:00',
  },
  faq: [],
  faqHidden: [],
};
