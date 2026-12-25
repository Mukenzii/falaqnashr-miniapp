/**
 * Bob ↔ bet ↔ audio moslik jadvalining bitta qatori (content.md §7).
 *
 * Qatorlar e-kitob mundarijasi (`BookEdition.toc`) tartibida boradi:
 * `tocIndex` — o'sha mundarijadagi o'rin. `title`/`anchor` mundarijadan
 * nusxa — mundarija qayta yaratilganda admin anchor bo'yicha qayta
 * moslaydi, shuning uchun ular shu yerda ham saqlanadi.
 */
export interface ChapterMapRow {
  tocIndex: number;
  title: string;
  anchor: string;
  /** Bosma nashrdagi bet raqami (1 dan) yoki null. */
  printPage: number | null;
  /** Mos audio bobning `order` i (0 dan) yoki null — moslik yo'q. */
  audioChapterOrder: number | null;
  /** O'sha bob ichidagi soniya; `audioChapterOrder` bo'lmasa null. */
  audioOffsetSec: number | null;
}
