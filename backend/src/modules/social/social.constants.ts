/** BullMQ navbat nomi — ijtimoiy modulning fon ishlari. */
export const SOCIAL_QUEUE = 'social';

/**
 * Taklif shartini tekshirish va mukofot berish (§3.13).
 *
 * Shart ("do'st 10 daqiqa o'qisa") vaqt o'tib bajariladi, ya'ni
 * biror so'rov paytida emas. Heartbeat'ga ulash gamifikatsiya
 * modulini ijtimoiy modulga bog'lab qo'yar va har heartbeat'ga
 * bitta so'rov qo'shardi; davriy tekshiruv esa bir necha
 * daqiqalik kechikish evaziga ikkalasidan ham qutqaradi.
 */
export const INVITE_REWARD_JOB = 'invite-reward-scan';

/** Tekshiruv oralig'i (cron) — besh daqiqada bir marta. */
export const INVITE_REWARD_PATTERN = '*/5 * * * *';

/**
 * Tugagan reyting davrlarini yopish va snapshot olish (§8.1).
 *
 * Kun chegarasidan (03:00 Toshkent) sal keyin: o'sha paytda
 * hafta, oy va yil ham almashadi, ya'ni bitta yurish uchalasini
 * ham qamrab oladi. Besh daqiqalik kechikish — kun yopilishiga
 * ulangan heartbeat'lar yozilib ulgursin uchun.
 */
export const LEADERBOARD_CLOSE_JOB = 'leaderboard-close';
export const LEADERBOARD_CLOSE_PATTERN = '5 3 * * *';

/**
 * Inventarga tushgan jismoniy sovg'alarni operator navbatiga
 * qo'shish (§9).
 *
 * Skaner, chunki sovg'a ikki moduldan keladi va gamifikatsiya
 * ijtimoiy modulga bog'lanmasligi kerak. Besh daqiqalik
 * kechikish pochta jo'natish uchun sezilmaydi.
 */
export const FULFILLMENT_SCAN_JOB = 'fulfillment-scan';
export const FULFILLMENT_SCAN_PATTERN = '*/5 * * * *';

/**
 * Yil yakunini oldindan hisoblash (§3.16).
 *
 * Har kuni kechasi ishga tushadi, lekin **faqat oyna ochiq
 * yoki yil tugagan bo'lsa** hisoblaydi (xizmatning o'zi
 * tekshiradi): yil o'rtasida hisoblangan yozuv to'liq
 * bo'lmas va kesh sifatida yotib, dekabrda yanvardagi
 * raqamlarni ko'rsatardi.
 */
export const WRAPPED_PRECOMPUTE_JOB = 'wrapped-precompute';

/**
 * Adminning qayta hisoblashi (§11.2) — kechki ishdan boshqa.
 *
 * **Alohida navbatda**: butun bazani qayta hisoblash soatlab
 * ketishi mumkin, worker esa bitta ishni ketma-ket bajaradi.
 * Umumiy navbatda tursa, har 5 daqiqada ishlashi kerak bo'lgan
 * yetkazib berish skaneri va davr yopish shu vaqt davomida
 * to'xtab turardi.
 */
export const WRAPPED_QUEUE = 'wrapped';
export const WRAPPED_RECOMPUTE_JOB = 'wrapped-recompute';
export const WRAPPED_PRECOMPUTE_PATTERN = '30 2 * * *';
