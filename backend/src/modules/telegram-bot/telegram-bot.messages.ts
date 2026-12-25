/**
 * Bot chat texts. Every phrase is taken as is from the mobile app's own
 * translations (assets/translations/{uz,ru,en}.json), so the bot speaks with
 * the app's wording:
 *   welcome   - auth.welcome
 *   askPhone  - auth.enter_phone
 *   phone     - auth.phone_label
 *   linked    - account_link.phone_success
 *   open      - v2notif.open
 */
export type BotLanguage = 'uz' | 'ru' | 'en';

export interface BotMessages {
  welcome: string;
  askPhone: string;
  phone: string;
  linked: string;
  open: string;
}

export const BOT_MESSAGES: Record<BotLanguage, BotMessages> = {
  uz: {
    welcome: 'Falaq Nashrga xush kelibsiz',
    askPhone: "Ro'yxatdan o'tish uchun telefon raqamingizni kiriting",
    phone: 'Telefon raqami',
    linked: "Telefon raqami muvaffaqiyatli bog'landi",
    open: 'Ochish',
  },
  ru: {
    welcome: 'Добро пожаловать в Falaq Nashr',
    askPhone: 'Введите номер телефона для регистрации',
    phone: 'Номер телефона',
    linked: 'Номер телефона успешно привязан',
    open: 'Открыть',
  },
  en: {
    welcome: 'Welcome to Falaq Nashr',
    askPhone: 'Enter your phone number to sign up',
    phone: 'Phone number',
    linked: 'Phone number linked successfully',
    open: 'Open',
  },
};

/** Telegram's `language_code` to a bot language; the app's default is Uzbek. */
export function botLanguage(languageCode?: string): BotLanguage {
  const code = (languageCode ?? '').toLowerCase();
  if (code.startsWith('ru')) return 'ru';
  if (code.startsWith('en')) return 'en';
  return 'uz';
}
