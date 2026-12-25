import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { AntiCheatRules } from './anti-cheat';

/** Vaqt oralig'i (millisekundda, yopiq-ochiq: `[from, to)`). */
export interface TimeRange {
  from: number;
  to: number;
}

export interface EbookSignal {
  /** Sahifa o'tishlari — absolyut vaqt (ms). */
  pageTurns: number[];
}

export interface AudioSignal {
  /** Shu oraliqda haqiqatan ijro etilgan soniyalar. */
  playingSeconds: number;
  playbackRate: number;
}

export interface AcceptInput {
  interval: TimeRange;
  format: BookFormat;
  foreground: boolean;
  ebook?: EbookSignal;
  audio?: AudioSignal;
  /** Shu foydalanuvchi uchun allaqachon hisoblangan oraliqlar. */
  covered?: TimeRange[];
  rules: AntiCheatRules;
}

export interface AcceptResult {
  acceptedSeconds: number;
  /**
   * Qabul qilingan aniq oraliqlar.
   *
   * Chaqiruvchi ularni `activity_intervals` ga yozadi (keyingi
   * heartbeat qayta sanamasin) va 03:00 kun chegarasidan o'tgan
   * oraliqni ikki kunga bo'ladi.
   */
  acceptedRanges: TimeRange[];
  /** Hisobga olingan sahifalar (juda tez varaqlanganlari kirmaydi). */
  countedPages: number;
  /**
   * Ilova da'vo qilgan sahifa o'tishlari soni.
   *
   * `countedPages` dan farqi ulush qoidasi uchun kerak
   * (`autoFlagRules.fastPageTurnSharePercent`, `moderation.md`
   * §3.7.1): "sahifalarning yarmi juda tez varaqlangan" degan
   * signalni faqat **maxraj** bilan aytish mumkin.
   */
  claimedPages: number;
  /** Ularning qanchasi `minSecondsPerPage` dan tez edi. */
  fastPages: number;
  /** Nega kamaytirilgani — jurnalga va adminka tekshiruviga. */
  reasons: string[];
}

/**
 * Bitta heartbeat oralig'idan nechta soniya hisobga olinishini
 * aniqlaydi (BACKEND_API.md §4.4).
 *
 * Sof funksiya: bazaga tegmaydi, shuning uchun qoidalarning har
 * biri alohida sinaladi. Qoidalar:
 *
 * — e-kitob daqiqasi faqat oxirgi `ebookPageTurnWindowSec` ichida
 *   sahifa o'tishi bo'lsa hisoblanadi;
 * — `minSecondsPerPage` dan tez varaqlangan sahifa na daqiqa, na
 *   sahifa beradi;
 * — fonda qolgan e-kitob hisoblanmaydi (`backgroundCounts`);
 * — audio faqat haqiqatan ijro etilganda, `maxPlaybackRateCounted`
 *   dan tez ijro esa umuman hisoblanmaydi;
 * — allaqachon hisoblangan oraliq (boshqa qurilma yoki sessiya)
 *   ikkinchi marta sanalmaydi.
 */
/** Hech narsa hisoblanmagan natija (har safar yangi massiv bilan). */
function rejected(
  reasons: string[],
  pages: { claimed?: number; fast?: number } = {},
): AcceptResult {
  return {
    acceptedSeconds: 0,
    acceptedRanges: [],
    countedPages: 0,
    claimedPages: pages.claimed ?? 0,
    fastPages: pages.fast ?? 0,
    reasons,
  };
}

export function computeAcceptedSeconds(input: AcceptInput): AcceptResult {
  const reasons: string[] = [];
  const duration = Math.max(0, input.interval.to - input.interval.from);
  if (duration === 0) {
    return rejected(['EMPTY_INTERVAL']);
  }

  // Avval shu oraliqning hali hisoblanmagan qismi ajratiladi: bir
  // vaqtda ikki qurilmada ochilgan kitob vaqtni ikki baravar
  // bermasligi kerak.
  const fresh = subtractCovered(input.interval, input.covered ?? []);
  if (!fresh.length) {
    return rejected(['ALREADY_COUNTED']);
  }
  if (totalMs(fresh) < duration) {
    reasons.push('PARTIAL_OVERLAP');
  }

  return input.format === BookFormat.AUDIO
    ? acceptAudio(input, fresh, reasons)
    : acceptEbook(input, fresh, reasons);
}

function acceptEbook(input: AcceptInput, fresh: TimeRange[], reasons: string[]): AcceptResult {
  if (!input.foreground && !input.rules.backgroundCounts) {
    // Fonda qolgan kitobning varaqlashlari umuman baholanmaydi,
    // shuning uchun ulush maxrajiga ham kirmaydi.
    return rejected([...reasons, 'BACKGROUND']);
  }

  const { counted, skipped } = countPageTurns(
    input.ebook?.pageTurns ?? [],
    input.rules.minSecondsPerPage,
  );
  const claimedPages = input.ebook?.pageTurns.length ?? 0;
  if (skipped > 0) {
    reasons.push('FAST_PAGE_TURNS');
  }
  if (!counted.length) {
    // Varaqlanmayotgan kitob — ochiq turgan, lekin o'qilmayotgan.
    // Sahifa hisobchilari baribir qaytariladi: "hammasi juda tez
    // varaqlangan" holati ham ulush qoidasiga kirishi kerak.
    return rejected([...reasons, 'NO_PAGE_TURNS'], { claimed: claimedPages, fast: skipped });
  }

  // Sahifa o'tishi o'zidan **oldingi va keyingi** oynani "jonli"
  // qiladi. Faqat oldinga qaralsa, kitobni ochib birinchi sahifani
  // 50 soniya o'qigan odam o'sha vaqtni yo'qotardi — varaqlash esa
  // aynan o'sha sahifa o'qilganining isboti. Tashlab ketilgan
  // kitobga qarshi himoya saqlanadi: varaqlash umuman bo'lmasa
  // hech narsa hisoblanmaydi, varaqlash to'xtasa esa ko'pi bilan
  // bitta oyna qo'shiladi. Loyiha tamoyili ham shunday —
  // "kechirimli, jazolovchi emas".
  const windowMs = input.rules.ebookPageTurnWindowSec * 1000;
  const live = mergeRanges(counted.map((turn) => ({ from: turn - windowMs, to: turn + windowMs })));
  const accepted = intersect(fresh, live);
  if (totalMs(accepted) < totalMs(fresh)) {
    reasons.push('OUTSIDE_PAGE_TURN_WINDOW');
  }

  // Sahifalar ham **qabul qilingan** oraliqdan sanaladi. Aks holda
  // allaqachon hisoblangan vaqtni qayta yuborib (1 soniyalik yangi
  // bo'lak bilan) o'sha 200 ta varaqlashni cheksiz marta
  // hisoblatish mumkin bo'lardi: vaqt qoplanadi, sahifalar esa yo'q.
  const countedPages = counted.filter((turn) =>
    accepted.some((range) => turn >= range.from && turn <= range.to),
  ).length;

  return {
    acceptedSeconds: Math.floor(totalMs(accepted) / 1000),
    acceptedRanges: accepted,
    countedPages,
    claimedPages,
    fastPages: skipped,
    reasons,
  };
}

function acceptAudio(input: AcceptInput, fresh: TimeRange[], reasons: string[]): AcceptResult {
  const audio = input.audio;
  const requiresPlaying = input.rules.audioRequiresPlaying;
  if (requiresPlaying && (!audio || audio.playingSeconds <= 0)) {
    return rejected([...reasons, 'NOT_PLAYING']);
  }
  if (audio && audio.playbackRate > input.rules.maxPlaybackRateCounted) {
    return rejected([...reasons, 'PLAYBACK_TOO_FAST']);
  }

  // Ijro soniyalari oraliqdan (va qoplanmagan qismidan) oshmaydi:
  // ilova "60 soniyalik oraliqda 600 soniya tingladim" deya olmaydi.
  const freshSeconds = Math.floor(totalMs(fresh) / 1000);
  // `audioRequiresPlaying: false` — "ijro signalini talab qilma"
  // degani, "audioni hisoblama" degani emas: signal bo'lmasa
  // oraliq davomiyligi olinadi. Aks holda bu bayroqni o'chirgan
  // admin audio vaqtini butunlay to'xtatib qo'yardi.
  const claimed = audio ? Math.floor(audio.playingSeconds) : freshSeconds;
  const accepted = Math.min(claimed, freshSeconds);
  if (accepted < claimed) {
    reasons.push('CLAMPED_TO_INTERVAL');
  }

  const acceptedSeconds = Math.max(0, accepted);
  // Audio uchun aniq qaysi soniyalar ijro etilgani noma'lum —
  // faqat nechtasi. Oraliqning boshidan shuncha vaqt olinadi:
  // qoplama tekshiruvi uchun muhimi joylashuv emas, uzunlik.
  return {
    acceptedSeconds,
    acceptedRanges: takePrefix(fresh, acceptedSeconds * 1000),
    countedPages: 0,
    claimedPages: 0,
    fastPages: 0,
    reasons,
  };
}

/** Oraliqlar to'plamining boshidan `budget` millisekundni oladi. */
function takePrefix(ranges: TimeRange[], budget: number): TimeRange[] {
  const result: TimeRange[] = [];
  let left = budget;

  for (const range of ranges) {
    if (left <= 0) {
      break;
    }
    const span = Math.min(range.to - range.from, left);
    result.push({ from: range.from, to: range.from + span });
    left -= span;
  }
  return result;
}

/**
 * Juda tez varaqlangan sahifalarni tashlab, qolganini qaytaradi.
 *
 * Taqqoslash **oxirgi hisobga olingan** sahifaga nisbatan: aks
 * holda 1 soniyalik qadam bilan varaqlagan odam har ikkinchi
 * sahifani hisoblatib olardi.
 */
function countPageTurns(
  turns: number[],
  minSecondsPerPage: number,
): {
  counted: number[];
  skipped: number;
} {
  const sorted = [...turns].sort((a, b) => a - b);
  const minGapMs = minSecondsPerPage * 1000;
  const counted: number[] = [];

  for (const turn of sorted) {
    const last = counted[counted.length - 1];
    if (last === undefined || turn - last >= minGapMs) {
      counted.push(turn);
    }
  }
  return { counted, skipped: sorted.length - counted.length };
}

/** Oraliqdan allaqachon hisoblangan qismlarni ayiradi. */
function subtractCovered(interval: TimeRange, covered: TimeRange[]): TimeRange[] {
  let parts: TimeRange[] = [interval];

  for (const block of mergeRanges(covered)) {
    const next: TimeRange[] = [];
    for (const part of parts) {
      if (block.to <= part.from || block.from >= part.to) {
        next.push(part);
        continue;
      }
      if (block.from > part.from) {
        next.push({ from: part.from, to: block.from });
      }
      if (block.to < part.to) {
        next.push({ from: block.to, to: part.to });
      }
    }
    parts = next;
  }
  return parts.filter((part) => part.to > part.from);
}

/** Qo'shni va kesishgan oraliqlarni birlashtiradi. */
export function mergeRanges(ranges: TimeRange[]): TimeRange[] {
  const sorted = [...ranges]
    .filter((range) => range.to > range.from)
    .sort((a, b) => a.from - b.from);
  const merged: TimeRange[] = [];

  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.from <= last.to) {
      last.to = Math.max(last.to, range.to);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

/** Ikki to'plamning kesishmasi. */
function intersect(a: TimeRange[], b: TimeRange[]): TimeRange[] {
  const result: TimeRange[] = [];
  for (const left of a) {
    for (const right of b) {
      const from = Math.max(left.from, right.from);
      const to = Math.min(left.to, right.to);
      if (to > from) {
        result.push({ from, to });
      }
    }
  }
  return mergeRanges(result);
}

function totalMs(ranges: TimeRange[]): number {
  return ranges.reduce((sum, range) => sum + (range.to - range.from), 0);
}
