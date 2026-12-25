import { audioChapterSpans, ebookChapterSpans, isChapterFinished } from './chapter-coverage';

describe('audioChapterSpans', () => {
  const chapters = [
    { order: 0, durationSeconds: 600 },
    { order: 1, durationSeconds: 900 },
    { order: 2, durationSeconds: null },
  ];

  it('bob davomiyligini aynan oladi', () => {
    // Tezlik bu yerda hisobga olinmaydi: qoplama devor vaqti bilan
    // emas, iste'mol qilingan kontent soniyalari bilan o'lchanadi
    // (`activity_intervals.content_seconds`).
    expect(audioChapterSpans(chapters)).toEqual([
      { chapterIndex: 0, expectedSeconds: 600 },
      { chapterIndex: 1, expectedSeconds: 900 },
    ]);
  });

  it("davomiyligi yo'q bob tashlanadi", () => {
    expect(audioChapterSpans([{ order: 0, durationSeconds: 0 }])).toEqual([]);
  });
});

describe('ebookChapterSpans', () => {
  const toc = [
    { title: '1-bob', anchor: 'a', percent: 0 },
    { title: '2-bob', anchor: 'b', percent: 25 },
    { title: '3-bob', anchor: 'c', percent: 75 },
  ];

  it("bob uzunligini qo'shnisidan chiqaradi", () => {
    // 60 daqiqa = 3600 soniya: 25% + 50% + 25%.
    expect(ebookChapterSpans(toc, 3600)).toEqual([
      { chapterIndex: 0, expectedSeconds: 900 },
      { chapterIndex: 1, expectedSeconds: 1800 },
      { chapterIndex: 2, expectedSeconds: 900 },
    ]);
  });

  it("umumiy vaqt noma'lum bo'lsa bo'sh qaytadi", () => {
    // O'lchov yo'q — bobni tugatganini tasdiqlab bo'lmaydi.
    expect(ebookChapterSpans(toc, null)).toEqual([]);
    expect(ebookChapterSpans(toc, 0)).toEqual([]);
  });

  it("mundarija bo'sh bo'lsa bo'sh qaytadi", () => {
    expect(ebookChapterSpans([], 3600)).toEqual([]);
    expect(ebookChapterSpans(null, 3600)).toEqual([]);
  });

  it("tartibsiz mundarijada ham uzunliklar manfiy bo'lmaydi", () => {
    const shuffled = [
      { title: '3-bob', anchor: 'c', percent: 75 },
      { title: '1-bob', anchor: 'a', percent: 0 },
      { title: '2-bob', anchor: 'b', percent: 25 },
    ];

    const spans = ebookChapterSpans(shuffled, 3600);

    // `chapterIndex` — mundarijadagi asl o'rin, tartiblangandan keyingi emas.
    expect(spans).toEqual([
      { chapterIndex: 1, expectedSeconds: 900 },
      { chapterIndex: 2, expectedSeconds: 1800 },
      { chapterIndex: 0, expectedSeconds: 900 },
    ]);
  });

  it("yaroqsiz foiz 0 deb o'qiladi", () => {
    const broken = [
      { title: '1-bob', anchor: 'a', percent: null as never },
      { title: '2-bob', anchor: 'b', percent: 50 },
    ];

    expect(ebookChapterSpans(broken, 3600)).toEqual([
      { chapterIndex: 0, expectedSeconds: 1800 },
      { chapterIndex: 1, expectedSeconds: 1800 },
    ]);
  });

  it('bir xil foizli boblar uzunliksiz qoladi', () => {
    const duplicate = [
      { title: '1-bob', anchor: 'a', percent: 50 },
      { title: '2-bob', anchor: 'b', percent: 50 },
    ];

    expect(ebookChapterSpans(duplicate, 3600)).toEqual([
      { chapterIndex: 1, expectedSeconds: 1800 },
    ]);
  });
});

describe('isChapterFinished', () => {
  it('qoplama ulushiga yetganda tugagan hisoblanadi', () => {
    expect(isChapterFinished(300, 600, 0.5)).toBe(true);
    expect(isChapterFinished(299, 600, 0.5)).toBe(false);
  });

  it("kutilgan vaqt noma'lum bo'lsa tugagan hisoblanmaydi", () => {
    // Aks holda `0 >= 0` bilan har bob tugagan bo'lib qolardi.
    expect(isChapterFinished(0, 0, 0.5)).toBe(false);
    expect(isChapterFinished(1000, 0, 0.5)).toBe(false);
  });

  it('bir daqiqadan qisqa band bob hisoblanmaydi', () => {
    // Mundarija foizlari yaxlitlangani uchun 0.1% masofadagi
    // bandlar bo'lishi mumkin — ular to'liq bob mukofotini
    // olmasligi kerak.
    expect(isChapterFinished(1000, 59, 0.5)).toBe(false);
    expect(isChapterFinished(30, 60, 0.5)).toBe(true);
  });

  it('qoplama 0 bo‘lsa ham sarflangan vaqt talab qilinadi', () => {
    // `minChapterCoverage` ning quyi chegarasi 0: admin uni nolga
    // qo'ysa, umuman o'qimasdan bobni "tugatgan" qilish mumkin
    // bo'lardi.
    expect(isChapterFinished(0, 600, 0)).toBe(false);
    expect(isChapterFinished(1, 600, 0)).toBe(true);
  });
});
