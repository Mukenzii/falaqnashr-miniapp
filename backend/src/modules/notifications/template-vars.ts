/**
 * Shablon o'zgaruvchilarining **yagona manbai**.
 *
 * Nega kerak: shablon matnini admin tahrirlaydi, o'zgaruvchilarni
 * esa server to'ldiradi. Ikkisi ajralib ketsa, `render` noma'lum
 * kalitni **o'z holicha qoldiradi** — ya'ni foydalanuvchi
 * "«{bookTitle}» endi audio formatda" degan matnni ko'radi.
 * Admin panel buni o'zi tekshirmaydi (atayin: ro'yxat serverda),
 * shuning uchun saqlashda server tekshiradi va ro'yxatni
 * `GET /admin/notifications/template-vars` orqali beradi.
 *
 * Ro'yxat **chaqiruv joyidan** olingan: har bir kod uchun
 * `templates.send(...)` ga nima uzatilsa, shu yerda bor. Yangi
 * o'zgaruvchi qo'shilsa shu fayl ham yangilanadi —
 * `template-vars.spec.ts` ikkisining ajralishini ushlaydi.
 */

/** Har bir shablonda bor: qabul qiluvchining ismi. */
export const GLOBAL_TEMPLATE_VARS: readonly string[] = ['name'];

/**
 * Kod → server to'ldiradigan o'zgaruvchilar.
 *
 * `[]` — **avtomatik yuboruvchisi yo'q** shablon (pastga qarang).
 */
export const TEMPLATE_VARS: Readonly<Record<string, readonly string[]>> = {
  // ── Avtomatik yuboriladigan shablonlar ──────────────────────────
  /** `goal-reminder.service.ts`. Kitob o'zgaruvchilari — ixtiyoriy. */
  REMINDER_GOAL: ['left', 'goalMinutes', 'minutesToday', 'bookTitle', 'chapter', 'bookId'],
  /** `celebration-notifier.service.ts` → `celebrationVars()`. */
  BADGE: ['acorns', 'badge', 'imageUrl'],
  LEVEL_UP: ['level', 'acorns'],
  LEADERBOARD_WIN: ['rank', 'points', 'period'],
  GIFT_READY: ['title'],
  REWARD_UNLOCKED: ['title'],
  REVIEW_APPROVED: ['acorns', 'bookId'],
  INVITE_QUALIFIED: ['friend', 'amount', 'imageUrl'],
  STREAK_MILESTONE: ['days', 'acorns'],
  STREAK_RESET: ['best', 'previous'],
  FREEZE_USED: ['streak'],
  /** `invites.service.ts` (`TEMPLATE_SEND_JOB`). */
  INVITE_ACCEPTED: ['friend', 'imageUrl'],
  /** `reviews.service.ts`. */
  REVIEW_REPLY: ['bookTitle', 'bookId'],
  /** `book-requests.processor.ts`. */
  BOOK_REQUEST_FULFILLED: ['bookTitle', 'bookId'],
  /** `notifications.processor.ts`. */
  SUBSCRIPTION_EXPIRY: ['days', 'plan', 'date'],
  /** `subscription-renewal.service.ts` (avtomatik yangilash). */
  SUBSCRIPTION_RENEW_SOON: ['days', 'plan', 'date', 'amount'],
  SUBSCRIPTION_RENEWED: ['plan', 'date', 'amount'],
  SUBSCRIPTION_RENEW_FAILED: ['plan', 'date', 'amount'],

  // ── Admin tarqatmasi orqali to'ldiriladiganlar ──────────────────
  //
  // Bu ikkitasini **avtomatik yuboruvchi yo'q**: kodda
  // `templates.send('NEW_BOOK', …)` chaqiruvi yo'q. Yangi kitob
  // e'loni admin panelidan `POST /admin/notifications/send` bilan
  // ketadi, server esa **biriktirilgan kitobdan** `{bookTitle}` va
  // `{bookId}` ni to'ldiradi (`sendRich`).
  //
  // Shuning uchun `{name}` bu yerda **yo'q**: tarqatma til bo'yicha
  // guruhlab bitta `INSERT` bilan yoziladi, har foydalanuvchi uchun
  // alohida render qilish 50 000 kishilik yuborishni
  // sekinlashtirardi.
  //
  // Kitob biriktirilmasa (`refId` bo'sh) o'zgaruvchi to'ldirilmaydi
  // — kontroller bunday matnni rad etadi.
  NEW_BOOK: ['bookTitle', 'bookId'],
  NEW_AUDIO_EDITION: ['bookTitle', 'bookId'],

  // Versiya raqamini server bilmaydi — matn tayyor bo'lishi kerak.
  APP_UPDATE: [],
};

/** Admin tarqatmasi (`POST /admin/notifications/send`) to'ldiradi. */
export const ADMIN_SEND_VARS: readonly string[] = ['bookTitle', 'bookId'];

/**
 * Avtomatik yuboruvchisi yo'q, admin tarqatmasi orqali ketadigan
 * kodlar.
 *
 * **Aniq ro'yxat**, o'zgaruvchilar to'plamidan taxmin qilinmaydi:
 * `REVIEW_REPLY` va `BOOK_REQUEST_FULFILLED` ham aynan
 * `bookTitle`/`bookId` ni oladi, lekin ular
 * `NotificationTemplateService.deliver` orqali ketadi va u `{name}`
 * ni **har doim** qo'shadi. Taxmin qilgan edim — natijada
 * `{name}` yozilgan "sharhingizga javob berildi" matni saqlashda
 * 400 olardi, holbuki u ishlaydi.
 */
export const ADMIN_SEND_CODES: ReadonlySet<string> = new Set(['NEW_BOOK', 'NEW_AUDIO_EDITION']);

/** Shu kodda ishlatilishi mumkin bo'lgan hamma o'zgaruvchi. */
export function allowedVarsFor(code: string): readonly string[] {
  const own = TEMPLATE_VARS[code];
  if (own === undefined) {
    // Noma'lum kod: `[]` — "hech narsa ruxsat etilmagan". Shuning
    // uchun chaqiruvchi **avval** `isKnownTemplateCode` bilan
    // tekshiradi va noma'lum kodni butunlay chetlab o'tadi: ro'yxat
    // yangilanmagan bo'lishi mumkin, saqlashni to'sish esa adminni
    // ishdan to'xtatardi.
    return [];
  }
  if (!own.length) {
    // Hech narsa to'ldirilmaydi, `{name}` ham: matn tayyor bo'lsin.
    return [];
  }
  // Admin tarqatmasi orqali ketadigan shablonlarda `{name}` yo'q:
  // u til bo'yicha guruhlab yoziladi, foydalanuvchi bo'yicha emas.
  return ADMIN_SEND_CODES.has(code) ? [...own] : [...GLOBAL_TEMPLATE_VARS, ...own];
}

/** Kod ro'yxatda bormi (noma'lum kodga tekshiruv qo'llanmaydi). */
export function isKnownTemplateCode(code: string): boolean {
  return Object.prototype.hasOwnProperty.call(TEMPLATE_VARS, code);
}

/** Matndagi `{x}` o'rin egallovchilari. */
export function placeholdersIn(text: string): string[] {
  return [...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]);
}

/**
 * Shablon obyektidagi **render qilinadigan hamma** maydondan
 * `{x}` larni yig'adi.
 *
 * `title`/`body`/`eyebrow` dan tashqari `deepLink`, `actions[]`
 * (yorliq va havola) va `meta[]` ham render qilinadi
 * (`NotificationTemplateService.deliver`). Ularni tekshirmasa,
 * `falaq://book/{bookld}` (xato yozilgan) kabi o'lik havola yoki
 * chipda qavslar bilan matn foydalanuvchiga borardi.
 */
export function templatePlaceholders(template: Record<string, any>): Set<string> {
  const found = new Set<string>();

  const scanText = (value: unknown): void => {
    if (typeof value === 'string') {
      for (const name of placeholdersIn(value)) found.add(name);
    }
  };

  /** `LocalizedText` — hamma tildagi matn tekshiriladi. */
  const scanLocalized = (value: unknown): void => {
    if (value && typeof value === 'object') {
      for (const text of Object.values(value as Record<string, unknown>)) scanText(text);
    }
  };

  for (const field of ['title', 'body', 'eyebrow'] as const) scanLocalized(template?.[field]);
  scanText(template?.deepLink);
  scanText(template?.imageUrl);

  for (const item of Array.isArray(template?.meta) ? template.meta : []) scanLocalized(item);

  for (const action of Array.isArray(template?.actions) ? template.actions : []) {
    scanLocalized(action?.label);
    scanText(action?.deepLink);
  }

  return found;
}
