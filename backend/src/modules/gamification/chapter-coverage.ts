import { TocEntry } from '@modules/content/toc.types';

/** Bitta bobning kutilgan davomiyligi (soniya). */
export interface ChapterSpan {
  chapterIndex: number;
  expectedSeconds: number;
}

/**
 * Bob tugagan deb hisoblanishi uchun eng kichik uzunlik.
 *
 * Mundarija foizlari bir o'nlikka yaxlitlanadi (`epub-toc.util.ts`),
 * ya'ni qo'shni bandlar 0.1% masofada bo'lishi mumkin — besh soatlik
 * kitobda bu 18 soniyalik "bob". Audio tomonda ham muqova yoki
 * mualliflik huquqi treki ikki soniya bo'ladi. Bunday bandlar uchun
 * to'liq bob mukofotini berish — yong'oqni tekinga tarqatish.
 */
const MIN_CHAPTER_SECONDS = 60;

/**
 * Audio boblarining kutilgan davomiyligi.
 *
 * Aniq qiymat: har bob alohida fayl, davomiyligi yuklash paytida
 * o'lchangan (`EncryptedAsset.durationSeconds`).
 *
 * Tezlashtirilgan ijro bu yerda **hisobga olinmaydi**: qoplama
 * o'lchovi sifatida devor vaqti emas, iste'mol qilingan **kontent**
 * soniyalari ishlatiladi (`activity_intervals.content_seconds`,
 * tezlikka ko'paytirilgan). Ilgari kutilgan vaqt eng tez ruxsat
 * etilgan tezlikka bo'linardi, hisoblangan vaqt esa masshtablanmasdi
 * — natijada 1× tinglovchiga bobning yarmi emas, choragi yetardi.
 */
export function audioChapterSpans(
  chapters: ReadonlyArray<{ order: number; durationSeconds: number | null }>,
): ChapterSpan[] {
  return chapters
    .filter((chapter) => (chapter.durationSeconds ?? 0) > 0)
    .map((chapter) => ({
      chapterIndex: chapter.order,
      expectedSeconds: chapter.durationSeconds as number,
    }));
}

/**
 * E-kitob boblarining kutilgan davomiyligi.
 *
 * Mundarija faqat bob **boshlanish foizini** biladi, davomiyligini
 * bilmaydi — u qo'shni boblar orasidagi masofadan chiqariladi va
 * kitobning umumiy kutilgan vaqtiga nisbatlanadi.
 *
 * `totalSeconds` noma'lum bo'lsa (admin `estimatedReadingMinutes`
 * ni to'ldirmagan) bo'sh ro'yxat qaytadi: bobni tugatganini
 * tasdiqlash uchun o'lchov yo'q, taxmin qilish esa yong'oqni
 * bepul tarqatish bo'lardi.
 */
export function ebookChapterSpans(
  toc: ReadonlyArray<TocEntry> | null,
  totalSeconds: number | null,
): ChapterSpan[] {
  if (!toc?.length || !totalSeconds || totalSeconds <= 0) {
    return [];
  }

  // Mundarija tartibsiz kelishi mumkin (admin tahrirlagan) —
  // foiz bo'yicha tartiblanadi, aks holda bob uzunliklari manfiy
  // chiqardi.
  const percents = toc
    .map((entry, index) => ({ index, percent: clampPercent(entry.percent) }))
    .sort((a, b) => a.percent - b.percent);

  const spans: ChapterSpan[] = [];
  for (let i = 0; i < percents.length; i += 1) {
    const from = percents[i].percent;
    const to = i + 1 < percents.length ? percents[i + 1].percent : 100;
    const share = (to - from) / 100;
    if (share <= 0) {
      continue;
    }
    spans.push({
      // `chapterIndex` — mundarijadagi asl o'rin (0 dan, §3.18),
      // tartiblangandan keyingi emas.
      chapterIndex: percents[i].index,
      expectedSeconds: Math.round(totalSeconds * share),
    });
  }
  return spans;
}

/**
 * Bob tugaganini aniqlaydi (§4.3 "Bob/kitob tugatish validatsiyasi").
 *
 * `chaptersCompleted` faqat maslahat: server bobni faqat o'sha bobda
 * o'tgan **qabul qilingan** vaqt kutilganining `minCoverage`
 * ulushiga yetganda tugagan deb hisoblaydi. Shuning uchun
 * mundarijani bosib o'tib ("bob tugadi" deb yuborib) yong'oq olib
 * bo'lmaydi.
 */
export function isChapterFinished(
  attributedSeconds: number,
  expectedSeconds: number,
  minCoverage: number,
): boolean {
  // Juda qisqa band bob hisoblanmaydi (yuqoridagi izoh).
  if (expectedSeconds < MIN_CHAPTER_SECONDS) {
    return false;
  }
  // Hech qanday vaqt sarflanmagan bob tugagan bo'lolmaydi.
  // `minChapterCoverage` ning ruxsat etilgan quyi chegarasi 0 —
  // admin uni nolga qo'ysa, umuman o'qimasdan `chaptersCompleted`
  // yuborib butun kitobni "tugatgan" qilish mumkin bo'lardi.
  if (attributedSeconds <= 0) {
    return false;
  }
  return attributedSeconds >= expectedSeconds * minCoverage;
}

function clampPercent(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(100, Math.max(0, value));
}
