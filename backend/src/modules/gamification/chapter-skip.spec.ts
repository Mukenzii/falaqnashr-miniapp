import { DEFAULT_ANTI_CHEAT } from './anti-cheat';
import { hasEnoughTime, reachedThreshold } from './book-finish';
import { isChapterFinished } from './chapter-coverage';

/**
 * Mobil feedback #26: "1-bobdan mundarija orqali oxirgi bobga
 * o'tib, uni oxirigacha tinglasa — `percent ≈ 100`" → `BOOK_FINISHED`
 * (+50), `AUDIOBOOKS_FINISHED` va nishonlar berilishi mumkin,
 * holbuki 1–2 bob tinglangan.
 *
 * Bu test himoyani **haqiqiy raqamlar bilan** qotiradi: foiz
 * yolg'iz yetarli emas, qabul qilingan soniyalar ulushi ham
 * talab qilinadi.
 */
describe('#26 — bob sakrab "tugatildi" olish mumkin emas', () => {
  const { minFinishShare, minChapterCoverage } = DEFAULT_ANTI_CHEAT;

  /** 10 soatlik audiokitob. */
  const BOOK_SECONDS = 10 * 60 * 60;
  /** Oxirgi bob — 20 daqiqa. */
  const LAST_CHAPTER_SECONDS = 20 * 60;

  it('foiz chegarasi o‘z-o‘zidan yetarli emas', () => {
    // Ilova yuborgan foiz chegaradan o'tgan…
    expect(reachedThreshold(99.5, 95)).toBe(true);
    // …lekin faqat oxirgi bob tinglangan.
    expect(hasEnoughTime(LAST_CHAPTER_SECONDS, BOOK_SECONDS, minFinishShare)).toBe(false);
  });

  it('bir-ikki bob tinglab kitobni tugatib bo‘lmaydi', () => {
    const twoChapters = LAST_CHAPTER_SECONDS * 2;

    expect(hasEnoughTime(twoChapters, BOOK_SECONDS, minFinishShare)).toBe(false);
  });

  it('haqiqatan tinglangan kitob tugatiladi', () => {
    const genuine = Math.ceil(BOOK_SECONDS * minFinishShare);

    expect(hasEnoughTime(genuine, BOOK_SECONDS, minFinishShare)).toBe(true);
  });

  /** O'lchovsiz tasdiqlash yong'oqni tekinga tarqatish bo'lardi. */
  it('kutilgan vaqt noma‘lum bo‘lsa tugatilmaydi', () => {
    expect(hasEnoughTime(BOOK_SECONDS, null, minFinishShare)).toBe(false);
    expect(hasEnoughTime(BOOK_SECONDS, 0, minFinishShare)).toBe(false);
  });

  describe('bob mukofoti (+5) ham sakrashdan himoyalangan', () => {
    it('mundarijani bosib o‘tish bob bermaydi', () => {
      // `chaptersCompleted` ilovadan keladi, lekin vaqt sarflanmagan.
      expect(isChapterFinished(0, LAST_CHAPTER_SECONDS, minChapterCoverage)).toBe(false);
    });

    it('bobning kichik qismi yetarli emas', () => {
      const tiny = Math.floor(LAST_CHAPTER_SECONDS * minChapterCoverage) - 1;

      expect(isChapterFinished(tiny, LAST_CHAPTER_SECONDS, minChapterCoverage)).toBe(false);
    });

    it('bobning yetarli qismi tinglansa — beriladi', () => {
      const enough = Math.ceil(LAST_CHAPTER_SECONDS * minChapterCoverage);

      expect(isChapterFinished(enough, LAST_CHAPTER_SECONDS, minChapterCoverage)).toBe(true);
    });

    /** Muqova yoki mualliflik huquqi treki bob hisoblanmaydi. */
    it('juda qisqa band bob hisoblanmaydi', () => {
      expect(isChapterFinished(60, 30, minChapterCoverage)).toBe(false);
    });
  });
});
