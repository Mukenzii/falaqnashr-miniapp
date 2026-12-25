import { REASON_CODES, flagView, flagViews, hasSignal, isSignal } from './anti-cheat-flags';

describe('flagView', () => {
  it("ma'lum signalga nom va daraja beradi", () => {
    expect(flagView('ROUND_THE_CLOCK')).toEqual({
      code: 'ROUND_THE_CLOCK',
      label: '24/7 faollik',
      severity: 'HIGH',
      kind: 'SIGNAL',
    });
  });

  it('hisob sababi REASON turida va LOW daraja bilan keladi', () => {
    expect(flagView('BACKGROUND')).toEqual({
      code: 'BACKGROUND',
      label: 'Kitob fonda qolgan',
      severity: 'LOW',
      kind: 'REASON',
    });
  });

  it('`accepted-seconds` dagi har bir sabab katalogda bor', () => {
    // Yangi sabab qo'shilib katalogga yozilmasa, panel xom kod
    // ko'rsatardi (admin panel hisoboti, 2026-11-15).
    const reasons = [
      'EMPTY_INTERVAL',
      'ALREADY_COUNTED',
      'PARTIAL_OVERLAP',
      'BACKGROUND',
      'NO_PAGE_TURNS',
      'FAST_PAGE_TURNS',
      'OUTSIDE_PAGE_TURN_WINDOW',
      'NOT_PLAYING',
      'PLAYBACK_TOO_FAST',
      'CLAMPED_TO_INTERVAL',
    ];
    for (const code of reasons) {
      // `label` dan tashqari `kind` va `severity` ham tekshiriladi:
      // faqat nom borligini tasdiqlagan test sabab kodining
      // `SIGNAL` deb yozilib qolishini o'tkazib yuborardi.
      expect(flagView(code)).toEqual({
        code,
        label: expect.not.stringMatching(new RegExp(`^${code}$`)),
        severity: 'LOW',
        kind: 'REASON',
      });
    }
  });

  it("noma'lum kod xom ko'rinishda, MEDIUM va SIGNAL bilan", () => {
    // `SIGNAL` ataylab: katalogga yozilmagan yangi qoida
    // "sabab" bo'lib jimgina e'tiborsiz qolmasligi kerak.
    expect(flagView('YANGI_QOIDA')).toEqual({
      code: 'YANGI_QOIDA',
      label: 'YANGI_QOIDA',
      severity: 'MEDIUM',
      kind: 'SIGNAL',
    });
  });
});

describe('flagViews', () => {
  it('takrorlarni olib tashlaydi', () => {
    expect(flagViews(['DAILY_CAP', 'DAILY_CAP', 'TOO_LONG'])).toHaveLength(2);
  });

  it("bo'sh ro'yxat va null", () => {
    expect(flagViews(null)).toEqual([]);
    expect(flagViews(undefined)).toEqual([]);
  });
});

describe('SIGNAL / REASON ajratish', () => {
  it('sabab navbat yaratmaydi, signal yaratadi', () => {
    expect(hasSignal(['BACKGROUND', 'FAST_PAGE_TURNS', 'EMPTY_INTERVAL'])).toBe(false);
    expect(hasSignal(['BACKGROUND', 'MULTI_ACCOUNT_DEVICE'])).toBe(true);
  });

  it("bayroq bo'lmasa signal ham yo'q", () => {
    expect(hasSignal([])).toBe(false);
    expect(hasSignal(null)).toBe(false);
    expect(hasSignal(undefined)).toBe(false);
  });

  it("noma'lum kod signal deb qaraladi", () => {
    expect(isSignal('YANGI_QOIDA')).toBe(true);
    expect(hasSignal(['YANGI_QOIDA'])).toBe(true);
  });

  it('`REASON_CODES` da faqat sabablar bor', () => {
    expect(REASON_CODES).toContain('BACKGROUND');
    expect(REASON_CODES).toContain('FAST_PAGE_TURNS');
    expect(REASON_CODES).not.toContain('MULTI_ACCOUNT_DEVICE');
    // Ulush signali sabab emas.
    expect(REASON_CODES).not.toContain('FAST_PAGE_TURN_SHARE');
    expect(REASON_CODES.every((code) => !isSignal(code))).toBe(true);
  });
});
