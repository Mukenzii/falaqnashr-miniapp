/**
 * Sozlama kalitlari reyestri: v2 ning 28 kaliti (ADMIN_API.md §2) va
 * ulardan oldin mavjud bo'lgan v1 kalitlari.
 *
 * Reyestr yagona haqiqat manbai: qaysi kalitlar umuman mavjud, ularning
 * har biri qaysi kanal orqali ilovaga boradi va audit jurnalida qanday
 * nom bilan ko'rinadi. Yangi kalit faqat shu yerga qo'shiladi — reyestrda
 * yo'q kalitni yozib bo'lmaydi.
 */

/** Kalit qiymati ilovaga qaysi yo'l bilan yetib boradi. */
export enum SettingChannel {
  /** Tokensiz `GET /settings` javobida (`contacts`, `support`). */
  PUBLIC_SETTINGS = 'PUBLIC_SETTINGS',
  /** `GET /app-config` ichida — faqat-server maydonlar olib tashlanib. */
  APP_CONFIG = 'APP_CONFIG',
  /** O'z endpointi orqali render qilinadi (`prizes` → `GET /leaderboards/prizes`). */
  OWN_ENDPOINT = 'OWN_ENDPOINT',
  /** Hech qachon ommaviy javobga chiqmaydi. */
  SERVER = 'SERVER',
}

interface SettingDefinition {
  readonly channel: SettingChannel;
  /** Audit jurnalidagi `entityLabel` — odam o'qiydigan nom. */
  readonly label: string;
}

const { PUBLIC_SETTINGS, APP_CONFIG, OWN_ENDPOINT, SERVER } = SettingChannel;

export const SETTING_REGISTRY = {
  contacts: { channel: PUBLIC_SETTINGS, label: 'Kontaktlar' },
  support: { channel: PUBLIC_SETTINGS, label: 'Yordam sahifasi' },
  featureFlags: { channel: APP_CONFIG, label: 'Feature flaglar' },
  gamification: { channel: APP_CONFIG, label: 'Gamification — umumiy' },
  antiCheat: { channel: APP_CONFIG, label: 'Anti-cheat' },
  earnRules: { channel: APP_CONFIG, label: "Yong'oq qoidalari" },
  dailyGoal: { channel: APP_CONFIG, label: 'Kunlik maqsad' },
  streak: { channel: APP_CONFIG, label: 'Seriya va muzlatgich' },
  levels: { channel: APP_CONFIG, label: 'Darajalar' },
  badges: { channel: APP_CONFIG, label: 'Nishonlar' },
  rewards: { channel: APP_CONFIG, label: "Sovg'alar" },
  giftBoxes: { channel: APP_CONFIG, label: "Sovg'a qutilari" },
  avatars: { channel: APP_CONFIG, label: 'Avatarlar va ramkalar' },
  yearlyChallenge: { channel: APP_CONFIG, label: 'Yillik marafon' },
  wrapped: { channel: APP_CONFIG, label: 'Yil yakuni' },
  celebrations: { channel: APP_CONFIG, label: 'Bayram va maskot matnlari' },
  leaderboards: { channel: APP_CONFIG, label: 'Reytinglar' },
  prizes: { channel: OWN_ENDPOINT, label: 'Sovrinlar' },
  referral: { channel: APP_CONFIG, label: "Do'stlar va taklif" },
  reviewTags: { channel: APP_CONFIG, label: 'Sharh teglari' },
  reviewSettings: { channel: APP_CONFIG, label: 'Sharh sozlamalari' },
  reviewModeration: { channel: SERVER, label: 'Sharh moderatsiyasi' },
  quoteCategories: { channel: APP_CONFIG, label: 'Iqtibos turkumlari' },
  search: { channel: APP_CONFIG, label: 'Qidiruv sozlamalari' },
  homeSections: { channel: APP_CONFIG, label: "Asosiy sahifa bo'limlari" },
  notificationTemplates: { channel: APP_CONFIG, label: 'Bildirishnoma shablonlari' },
  subscription: { channel: APP_CONFIG, label: 'Obuna ekrani va darajalar' },
  paymentMethods: { channel: APP_CONFIG, label: "To'lov usullari" },
  regions: { channel: APP_CONFIG, label: 'Viloyatlar' },
  survey: { channel: APP_CONFIG, label: "Ro'yxatdan keyingi so'rovnoma" },

  // ── v2 dan oldingi kalitlar (ADMIN_API.md §2 ro'yxatida yo'q) ──────
  /** DOCX → EPUB uslub xaritasi; `DocxConvertService` o'qiydi. */
  'content.docxStyleMap': { channel: SERVER, label: 'DOCX uslub xaritasi' },
} as const satisfies Record<string, SettingDefinition>;

export type SettingKey = keyof typeof SETTING_REGISTRY;

export const SETTING_KEYS = Object.keys(SETTING_REGISTRY) as SettingKey[];

export function isSettingKey(key: string): key is SettingKey {
  return Object.prototype.hasOwnProperty.call(SETTING_REGISTRY, key);
}

function keysWithChannel(channel: SettingChannel): SettingKey[] {
  return SETTING_KEYS.filter((key) => SETTING_REGISTRY[key].channel === channel);
}

/**
 * Tokensiz `GET /settings` javobiga tushadigan yagona kalitlar
 * (BACKEND_API.md §6.3). Ro'yxat oq: yangi kalit avtomatik ochilmaydi.
 */
export const PUBLIC_SETTING_KEYS = keysWithChannel(PUBLIC_SETTINGS);

/** `GET /app-config` yig'iladigan kalitlar. */
export const APP_CONFIG_SETTING_KEYS = keysWithChannel(APP_CONFIG);

/**
 * Kalit yozilganda `configVersion` oshadimi (D7).
 * Faqat-server kalit hech kimning keshiga ta'sir qilmaydi, qolgan hammasi —
 * `GET /app-config` yoki `GET /leaderboards/prizes` keshini yangilaydi.
 */
export function bumpsConfigVersion(key: SettingKey): boolean {
  return SETTING_REGISTRY[key].channel !== SERVER;
}

/**
 * `support` hujjatining ichidagi, ilovaga yuborilmaydigan maydonlar.
 * `faqHidden` — admin vaqtincha yashirgan savollar; ilova parseri uni o'qimaydi.
 */
export const SUPPORT_INTERNAL_FIELDS = ['faqHidden'] as const;
