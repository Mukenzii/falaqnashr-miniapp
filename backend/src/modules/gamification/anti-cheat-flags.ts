import { ApiProperty } from '@nestjs/swagger';

/**
 * Anti-cheat bayroqlari katalogi (moderation.md §3.7, social.md §12).
 *
 * Bayroq kodlari sessiya qatorida (`activity_sessions.flags`)
 * matn sifatida yotadi; panel ularga nom va darajani shu yerdan
 * oladi. Noma'lum kod **ko'rsatiladi** (xom kod, `MEDIUM`) —
 * yangi qoida qo'shilganda panel buzilmasligi kerak.
 *
 * Ro'yxatda **ikki xil** yozuv bor va ularni aralashtirmaslik
 * kerak (admin panel hisoboti, 2026-11-15):
 *
 * — `SIGNAL` — shubhali xatti-harakat belgisi, operator qarashi
 *   kerak bo'lgan narsa (`anti-cheat.ts` qoidalari);
 * — `REASON` — vaqt nega kesilganining oddiy hisob-kitob sababi
 *   (`accepted-seconds.ts`). Fonda qolgan kitob yoki ikkinchi
 *   qurilmada takrorlangan oraliq — normal hodisa, hech kimni
 *   ayblamaydi.
 *
 * `kind` ni panel guruhlash uchun ishlatadi, **server ham**:
 * 2026-11-17 dan boshlab sessiyani operator navbatiga
 * (`review_status = OPEN`) faqat `SIGNAL` qo'yadi va reyting
 * g'olibi ham faqat signal tufayli bloklanadi (`social.md`
 * §8.4–8.5). Ilgari har qanday bayroq navbat yaratardi, shuning
 * uchun navbatning deyarli hammasi sababdan iborat edi (prodda
 * 51 ta `OPEN` ishning birortasida ham signal yo'q edi).
 *
 * Ajratish `REASON_CODES` orqali amalga oshadi: SQL tomoni
 * "bayroqlarning hammasi ma'lum sabab emasmi" deb tekshiradi
 * (`NOT (flags <@ REASON_CODES)`), ya'ni **noma'lum kod signal
 * deb qaraladi** — `flagView` dagi standart bilan bir xil.
 */
export type FlagSeverity = 'LOW' | 'MEDIUM' | 'HIGH';

/** Yozuv turi — yuqoridagi izohga qarang. */
export type FlagKind = 'SIGNAL' | 'REASON';

export interface FlagView {
  code: string;
  label: string;
  severity: FlagSeverity;
  kind: FlagKind;
}

/** `FlagView` ning Swagger ta'rifi — barcha bayroq ro'yxatlari shu shaklda. */
export class FlagViewDto implements FlagView {
  @ApiProperty({ example: 'BACKGROUND' }) code: string;
  @ApiProperty({ example: 'Kitob fonda qolgan' }) label: string;
  @ApiProperty({ enum: ['LOW', 'MEDIUM', 'HIGH'] }) severity: FlagSeverity;
  @ApiProperty({
    enum: ['SIGNAL', 'REASON'],
    description: '`SIGNAL` — shubha belgisi; `REASON` — vaqt kesilishining hisob sababi',
  })
  kind: FlagKind;
}

interface FlagMeta {
  label: string;
  severity: FlagSeverity;
  kind: FlagKind;
}

const CATALOG: Readonly<Record<string, FlagMeta>> = {
  // ── O'qish sessiyasi signallari (`antiCheat.autoFlagRules`) ────
  //
  // Qoidalar `anti-cheat-signals.ts` da; sessiya yopilganda
  // (`SessionSignalsService`) va heartbeat'da baholanadi.
  // Chegaralar — `antiCheat` sozlamasida, `null` qoidani
  // o'chiradi (`moderation.md` §3.7.1).
  TOO_LONG: { label: 'Juda uzun sessiya', severity: 'MEDIUM', kind: 'SIGNAL' },
  ROUND_THE_CLOCK: { label: '24/7 faollik', severity: 'HIGH', kind: 'SIGNAL' },
  FLAT_INTERVALS: { label: 'Juda tekis intervallar', severity: 'MEDIUM', kind: 'SIGNAL' },
  MULTI_ACCOUNT_DEVICE: {
    label: "Bir qurilmada ko'p akkaunt",
    severity: 'HIGH',
    kind: 'SIGNAL',
  },
  CONCURRENT_DEVICES: {
    label: 'Bir vaqtda bir nechta qurilma',
    severity: 'MEDIUM',
    kind: 'SIGNAL',
  },
  DAILY_CAP: { label: 'Kunlik limitdan oshdi', severity: 'LOW', kind: 'SIGNAL' },
  FUTURE_TIME: { label: 'Kelajak vaqt', severity: 'MEDIUM', kind: 'SIGNAL' },
  HIGH_PLAYBACK_RATE: { label: 'Yuqori tezlik', severity: 'LOW', kind: 'SIGNAL' },
  // Ulush bo'yicha qoida — `FAST_PAGE_TURNS` dan **alohida** kod
  // (`moderation.md` §3.7.1): o'sha kod bitta heartbeat'da tez
  // varaqlangan sahifa borligini aytadi (sabab), bu esa butun
  // sessiyada ularning ulushi chegaradan oshganini (signal).
  FAST_PAGE_TURN_SHARE: {
    label: "Sahifalarning ko'pi juda tez varaqlangan",
    severity: 'MEDIUM',
    kind: 'SIGNAL',
  },

  // Sessiya ro'yxatdan o'tmagan (yoki umuman aytilmagan) qurilmadan
  // ochilgan. Qurilma nomini ilova o'zi yuboradi, ya'ni qurilma
  // qoidalarini aylanib o'tishning eng oson yo'li — nom bermaslik.
  UNKNOWN_DEVICE: {
    label: "Ro'yxatdan o'tmagan qurilma",
    severity: 'MEDIUM',
    kind: 'SIGNAL',
  },

  // Oflayn navbat juda orqadagi vaqtni yozmoqchi bo'ldi
  // (`maxOfflineBackfillDays` oynasi ichida, lekin jonli oqim
  // yeta olmaydigan darajada orqada). Signal: haqiqiy oflayn
  // o'qish ham bo'lishi mumkin, lekin operator ko'rishi kerak.
  OFFLINE_BACKFILL: {
    label: 'Oflayn navbat orqadagi vaqtni yozdi',
    severity: 'MEDIUM',
    kind: 'SIGNAL',
  },

  // Takliflar (social.md §10, §12) — bir xil jadvalda, chunki
  // panel ikkala ro'yxatda ham `{code,label,severity}` kutadi.
  // Bu uchtasi, signallardan farqli, **haqiqatan yoziladi**
  // (`InviteFlag`).
  SAME_DEVICE: {
    label: 'Taklif qiluvchi bilan bir qurilma',
    severity: 'HIGH',
    kind: 'SIGNAL',
  },
  MONTHLY_CAP: { label: 'Oylik limitdan oshgan', severity: 'LOW', kind: 'SIGNAL' },
  BURST_SIGNUPS: { label: "Qisqa vaqtda ko'p taklif", severity: 'MEDIUM', kind: 'SIGNAL' },

  // ── Hisob-kitob sabablari (`accepted-seconds.ts`) ──────────────
  // Hammasi `LOW`: bular ayblov emas, "vaqt nega kamaydi" degan
  // izoh. Operator uchun ma'lumot, qaror talab qilmaydi.
  EMPTY_INTERVAL: { label: "Bo'sh oraliq", severity: 'LOW', kind: 'REASON' },
  ALREADY_COUNTED: {
    label: 'Bu vaqt allaqachon hisoblangan',
    severity: 'LOW',
    kind: 'REASON',
  },
  PARTIAL_OVERLAP: {
    label: 'Oraliqning bir qismi takrorlangan',
    severity: 'LOW',
    kind: 'REASON',
  },
  BACKGROUND: { label: 'Kitob fonda qolgan', severity: 'LOW', kind: 'REASON' },
  NO_PAGE_TURNS: { label: "Varaqlash yo'q", severity: 'LOW', kind: 'REASON' },
  // Sabab, signal emas: bu kod bitta heartbeat'da tez varaqlangan
  // sahifalar bo'lganini va ular hisobga olinmaganini aytadi.
  // Ulush bo'yicha signal alohida kod — `FAST_PAGE_TURN_SHARE`
  // (yuqorida), chunki u butun sessiyaga tegishli.
  FAST_PAGE_TURNS: {
    label: 'Tez varaqlangan sahifalar tashlandi',
    severity: 'LOW',
    kind: 'REASON',
  },
  OUTSIDE_PAGE_TURN_WINDOW: {
    label: 'Varaqlash oynasidan tashqarida',
    severity: 'LOW',
    kind: 'REASON',
  },
  NOT_PLAYING: { label: 'Audio ijro etilmagan', severity: 'LOW', kind: 'REASON' },
  PLAYBACK_TOO_FAST: {
    label: 'Ijro tezligi chegaradan yuqori',
    severity: 'LOW',
    kind: 'REASON',
  },
  CLAMPED_TO_INTERVAL: {
    label: "Da'vo qilingan vaqt oraliqqa qisqartirildi",
    severity: 'LOW',
    kind: 'REASON',
  },
};

/**
 * Noma'lum kod uchun standart: `MEDIUM` va `SIGNAL`.
 *
 * `SIGNAL` ataylab: yangi qoida qo'shilib katalogga yozilmasa,
 * u operator ko'rishi kerak bo'lgan narsa deb taxmin qilinadi.
 * Teskarisi xavfli bo'lardi — haqiqiy signal "sabab" bo'lib
 * ko'rinib, jimgina e'tiborsiz qolardi.
 */
export function flagView(code: string): FlagView {
  const meta = CATALOG[code];
  return {
    code,
    label: meta?.label ?? code,
    severity: meta?.severity ?? 'MEDIUM',
    kind: meta?.kind ?? 'SIGNAL',
  };
}

/**
 * Ma'lum **sabab** kodlari — SQL tomoni uchun.
 *
 * Signal ro'yxati emas, ataylab: noma'lum kod signal deb
 * qaraladi (`flagView` dagi standart bilan bir xil sabab —
 * yangi qoida katalogga yozilmasa, u jimgina e'tiborsiz
 * qolmasin). Shuning uchun SQL `NOT (flags <@ $n::text[])`
 * shaklida yoziladi: "hamma bayroq ma'lum sabab emas".
 */
export const REASON_CODES: readonly string[] = Object.freeze(
  Object.entries(CATALOG)
    .filter(([, meta]) => meta.kind === 'REASON')
    .map(([code]) => code),
);

/** Kod operator qarashi kerak bo'lgan signalmi. */
export function isSignal(code: string): boolean {
  return flagView(code).kind === 'SIGNAL';
}

/**
 * Bayroqlar orasida signal bormi — sessiyani operator navbatiga
 * qo'yish shartini aynan shu belgilaydi.
 */
export function hasSignal(codes: readonly string[] | null | undefined): boolean {
  return (codes ?? []).some(isSignal);
}

export function flagViews(codes: readonly string[] | null | undefined): FlagView[] {
  // Takrorlanmas: bir foydalanuvchining o'nlab sessiyasida
  // bir xil bayroq bo'ladi, panel esa ro'yxatni bir marta
  // ko'rsatishi kerak.
  return [...new Set(codes ?? [])].map(flagView);
}
