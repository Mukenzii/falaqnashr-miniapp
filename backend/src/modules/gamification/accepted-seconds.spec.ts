import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { computeAcceptedSeconds, mergeRanges, TimeRange } from './accepted-seconds';
import { DEFAULT_ANTI_CHEAT, parseAntiCheat } from './anti-cheat';

const T0 = Date.parse('2026-10-14T20:33:00.000Z');
const sec = (n: number) => n * 1000;

const ebook = (over: Record<string, unknown> = {}) => ({
  interval: { from: T0, to: T0 + sec(60) },
  format: BookFormat.EBOOK,
  foreground: true,
  ebook: { pageTurns: [T0 + sec(5), T0 + sec(41), T0 + sec(58)] },
  rules: DEFAULT_ANTI_CHEAT,
  ...over,
});

const audio = (over: Record<string, unknown> = {}) => ({
  interval: { from: T0, to: T0 + sec(60) },
  format: BookFormat.AUDIO,
  foreground: true,
  audio: { playingSeconds: 60, playbackRate: 1 },
  rules: DEFAULT_ANTI_CHEAT,
  ...over,
});

describe('e-kitob', () => {
  // Hujjatdagi misol: 60 soniyalik oraliq, uchta sahifa (§4.2).
  it('odatiy oraliq to‘liq hisoblanadi', () => {
    const result = computeAcceptedSeconds(ebook());

    expect(result.acceptedSeconds).toBe(60);
    expect(result.countedPages).toBe(3);
  });

  // "Fonda ochiq qoldirilgan kitob yong'oq bermaydi."
  it('fonda hisoblanmaydi', () => {
    const result = computeAcceptedSeconds(ebook({ foreground: false }));

    expect(result).toMatchObject({
      acceptedSeconds: 0,
      reasons: expect.arrayContaining(['BACKGROUND']),
    });
  });

  it('backgroundCounts yoqilsa fonda ham hisoblanadi', () => {
    const rules = { ...DEFAULT_ANTI_CHEAT, backgroundCounts: true };

    expect(computeAcceptedSeconds(ebook({ foreground: false, rules })).acceptedSeconds).toBe(60);
  });

  // Ochiq turgan, lekin o'qilmayotgan kitob.
  it('sahifa o‘tmasa hisoblanmaydi', () => {
    const result = computeAcceptedSeconds(ebook({ ebook: { pageTurns: [] } }));

    expect(result).toMatchObject({
      acceptedSeconds: 0,
      reasons: expect.arrayContaining(['NO_PAGE_TURNS']),
    });
  });

  // 6 soniyadan tez varaqlangan sahifalar na daqiqa, na sahifa beradi.
  it('juda tez varaqlash sahifa bermaydi', () => {
    const turns = [0, 1, 2, 3, 4].map((i) => T0 + sec(i));

    const result = computeAcceptedSeconds(ebook({ ebook: { pageTurns: turns } }));

    expect(result.countedPages).toBe(1);
    expect(result.reasons).toContain('FAST_PAGE_TURNS');
  });

  // Taqqoslash oxirgi HISOBGA OLINGAN sahifaga nisbatan: aks holda
  // 1 soniyalik qadam bilan har ikkinchi sahifa hisoblanardi.
  it('chegara oxirgi hisoblangan sahifaga nisbatan', () => {
    const turns = [0, 4, 8, 12].map((i) => T0 + sec(i));

    expect(computeAcceptedSeconds(ebook({ ebook: { pageTurns: turns } })).countedPages).toBe(2);
  });

  it('chegaradagi oraliq hisoblanadi', () => {
    const turns = [T0, T0 + sec(6)];

    expect(computeAcceptedSeconds(ebook({ ebook: { pageTurns: turns } })).countedPages).toBe(2);
  });

  it('tartibsiz kelgan sahifalar saralanadi', () => {
    const turns = [T0 + sec(40), T0 + sec(5), T0 + sec(20)];

    expect(computeAcceptedSeconds(ebook({ ebook: { pageTurns: turns } })).countedPages).toBe(3);
  });

  // Sahifa o'tishi oynasidan tashqaridagi vaqt hisoblanmaydi.
  it('oynadan tashqaridagi qism kesiladi', () => {
    const rules = { ...DEFAULT_ANTI_CHEAT, ebookPageTurnWindowSec: 30 };
    const result = computeAcceptedSeconds(
      ebook({
        interval: { from: T0, to: T0 + sec(120) },
        ebook: { pageTurns: [T0 + sec(5)] },
        rules,
      }),
    );

    // Oyna: [5s, 35s] → oraliqning 35 soniyasi.
    expect(result.acceptedSeconds).toBe(35);
    expect(result.reasons).toContain('OUTSIDE_PAGE_TURN_WINDOW');
  });

  // Oldingi oraliqdagi sahifa o'tishi keyingi oraliqni ham jonli qiladi.
  it('oldingi sahifa o‘tishi keyingi oraliqni qoplaydi', () => {
    const result = computeAcceptedSeconds(
      ebook({
        interval: { from: T0 + sec(60), to: T0 + sec(120) },
        ebook: { pageTurns: [T0 + sec(55)] },
      }),
    );

    expect(result.acceptedSeconds).toBe(60);
  });
});

describe('audio', () => {
  it('ijro etilgan soniyalar hisoblanadi', () => {
    expect(computeAcceptedSeconds(audio()).acceptedSeconds).toBe(60);
  });

  it('ijro etilmayotgan bo‘lsa hisoblanmaydi', () => {
    const result = computeAcceptedSeconds(audio({ audio: { playingSeconds: 0, playbackRate: 1 } }));

    expect(result).toMatchObject({
      acceptedSeconds: 0,
      reasons: expect.arrayContaining(['NOT_PLAYING']),
    });
  });

  // Audio fonda ijro etilishi odatiy hol — pleyer sahifaga bog'liq emas.
  it('fonda ham hisoblanadi', () => {
    expect(computeAcceptedSeconds(audio({ foreground: false })).acceptedSeconds).toBe(60);
  });

  // Ilova "60 soniyalik oraliqda 600 soniya tingladim" deya olmaydi.
  it('ijro soniyalari oraliqdan oshmaydi', () => {
    const result = computeAcceptedSeconds(
      audio({ audio: { playingSeconds: 600, playbackRate: 1 } }),
    );

    expect(result.acceptedSeconds).toBe(60);
    expect(result.reasons).toContain('CLAMPED_TO_INTERVAL');
  });

  it('qisman ijro qisman hisoblanadi', () => {
    expect(
      computeAcceptedSeconds(audio({ audio: { playingSeconds: 25, playbackRate: 1 } }))
        .acceptedSeconds,
    ).toBe(25);
  });

  it('juda tez ijro hisoblanmaydi', () => {
    const result = computeAcceptedSeconds(
      audio({ audio: { playingSeconds: 60, playbackRate: 2.5 } }),
    );

    expect(result).toMatchObject({
      acceptedSeconds: 0,
      reasons: expect.arrayContaining(['PLAYBACK_TOO_FAST']),
    });
  });

  it('chegaradagi tezlik hisoblanadi', () => {
    expect(
      computeAcceptedSeconds(audio({ audio: { playingSeconds: 60, playbackRate: 2 } }))
        .acceptedSeconds,
    ).toBe(60);
  });
});

describe('oraliqlar qoplanishi', () => {
  // Bir vaqtda ikki qurilmada ochilgan kitob vaqtni ikki baravar
  // bermasligi kerak (§4.4).
  it('to‘liq qoplangan oraliq hisoblanmaydi', () => {
    const covered: TimeRange[] = [{ from: T0 - sec(10), to: T0 + sec(70) }];

    const result = computeAcceptedSeconds(ebook({ covered }));

    expect(result).toMatchObject({
      acceptedSeconds: 0,
      reasons: expect.arrayContaining(['ALREADY_COUNTED']),
    });
  });

  it('qisman qoplangan oraliqdan qolgani hisoblanadi', () => {
    const covered: TimeRange[] = [{ from: T0, to: T0 + sec(30) }];

    const result = computeAcceptedSeconds(ebook({ covered }));

    expect(result.acceptedSeconds).toBe(30);
    expect(result.reasons).toContain('PARTIAL_OVERLAP');
  });

  it('audio uchun ham qoplanish ishlaydi', () => {
    const covered: TimeRange[] = [{ from: T0, to: T0 + sec(45) }];

    expect(computeAcceptedSeconds(audio({ covered })).acceptedSeconds).toBe(15);
  });

  it('o‘rtasidan qoplangan oraliq ikkiga bo‘linadi', () => {
    const covered: TimeRange[] = [{ from: T0 + sec(20), to: T0 + sec(40) }];

    expect(computeAcceptedSeconds(audio({ covered })).acceptedSeconds).toBe(40);
  });

  it('tegib turgan oraliqlar qoplamaydi', () => {
    const covered: TimeRange[] = [{ from: T0 - sec(60), to: T0 }];

    expect(computeAcceptedSeconds(audio({ covered })).acceptedSeconds).toBe(60);
  });
});

describe('chekka holatlar', () => {
  it('bo‘sh oraliq', () => {
    const result = computeAcceptedSeconds(ebook({ interval: { from: T0, to: T0 } }));

    expect(result).toMatchObject({ acceptedSeconds: 0, reasons: ['EMPTY_INTERVAL'] });
  });

  it('teskari oraliq', () => {
    expect(
      computeAcceptedSeconds(ebook({ interval: { from: T0 + sec(60), to: T0 } })).acceptedSeconds,
    ).toBe(0);
  });

  it('audio ma‘lumotisiz audio sessiya', () => {
    expect(computeAcceptedSeconds(audio({ audio: undefined })).acceptedSeconds).toBe(0);
  });
});

describe('mergeRanges', () => {
  it('kesishganlarni birlashtiradi', () => {
    expect(
      mergeRanges([
        { from: 0, to: 10 },
        { from: 5, to: 20 },
      ]),
    ).toEqual([{ from: 0, to: 20 }]);
  });

  it('ajralganlarni saqlaydi', () => {
    expect(
      mergeRanges([
        { from: 0, to: 10 },
        { from: 20, to: 30 },
      ]),
    ).toHaveLength(2);
  });

  it('bo‘sh oraliqlarni tashlaydi', () => {
    expect(mergeRanges([{ from: 5, to: 5 }])).toEqual([]);
  });
});

describe('parseAntiCheat', () => {
  it('sozlama yo‘q bo‘lsa standart', () => {
    expect(parseAntiCheat(null)).toEqual(DEFAULT_ANTI_CHEAT);
  });

  it('oraliqdagi qiymat qabul qilinadi', () => {
    expect(parseAntiCheat({ minSecondsPerPage: 10 }).minSecondsPerPage).toBe(10);
  });

  // Buzuq konfiguratsiya anti-cheat'ni o'chirib qo'ymasligi kerak.
  it.each([-1, 0.5, 100, 'matn', null])(
    'oraliqdan chiqqan qiymat (%p) standart bilan almashadi',
    (value) => {
      expect(parseAntiCheat({ maxClientClockSkewMin: value }).maxClientClockSkewMin).toBe(5);
    },
  );

  it('mantiqiy maydonlar o‘qiladi', () => {
    expect(parseAntiCheat({ backgroundCounts: true }).backgroundCounts).toBe(true);
    expect(parseAntiCheat({ backgroundCounts: 'ha' }).backgroundCounts).toBe(false);
  });
});

describe('sahifalar qabul qilingan oraliqdan sanaladi', () => {
  const T0 = Date.parse('2026-10-14T20:30:00+05:00');

  it('qoplangan oraliqdagi varaqlashlar qayta hisoblanmaydi', () => {
    // Birinchi marta: 60 soniyalik oraliq, 3 ta varaqlash.
    const interval = { from: T0, to: T0 + 60_000 };
    const pageTurns = [T0 + 5_000, T0 + 30_000, T0 + 55_000];
    const rules = { ...DEFAULT_ANTI_CHEAT };

    const first = computeAcceptedSeconds({
      interval,
      format: BookFormat.EBOOK,
      foreground: true,
      ebook: { pageTurns },
      rules,
    });
    expect(first.countedPages).toBe(3);

    // Ikkinchi marta: o'sha varaqlashlar, oraliq 1 soniyaga
    // uzaytirilgan — faqat o'sha bir soniya yangi.
    const second = computeAcceptedSeconds({
      interval: { from: T0, to: T0 + 61_000 },
      format: BookFormat.EBOOK,
      foreground: true,
      ebook: { pageTurns },
      covered: [interval],
      rules,
    });

    expect(second.acceptedSeconds).toBe(1);
    expect(second.countedPages).toBe(0);
  });
});
