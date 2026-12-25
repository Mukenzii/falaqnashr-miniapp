import { DEFAULT_ANTI_CHEAT } from './anti-cheat';
import { DEFAULT_AUTO_FLAG_RULES } from './auto-flag-rules';
import {
  SessionSignalFacts,
  detectHeartbeatSignals,
  detectSessionSignals,
  isFlat,
} from './anti-cheat-signals';

const rulesWith = (auto: Partial<typeof DEFAULT_AUTO_FLAG_RULES>, top = {}) => ({
  ...DEFAULT_ANTI_CHEAT,
  ...top,
  autoFlagRules: { ...DEFAULT_AUTO_FLAG_RULES, ...auto },
});

const facts = (over: Partial<SessionSignalFacts> = {}): SessionSignalFacts => ({
  sessionSeconds: 600,
  activeHoursToday: 2,
  acceptedSecondsToday: 3600,
  pagesClaimed: 0,
  pagesFast: 0,
  accountsOnDevice: 1,
  deviceRegistered: true,
  concurrentDeviceSessions: 0,
  sessionSecondsToday: [600],
  dayFlags: [],
  ...over,
});

describe('detectSessionSignals', () => {
  it('oddiy sessiyada bayroq yo‘q', () => {
    expect(detectSessionSignals(facts(), rulesWith({}))).toEqual([]);
  });

  it('TOO_LONG — chegaraga tenglik ham hisoblanadi', () => {
    const rules = rulesWith({ longSessionMinutes: 60 });

    expect(detectSessionSignals(facts({ sessionSeconds: 3600 }), rules)).toContain('TOO_LONG');
    expect(detectSessionSignals(facts({ sessionSeconds: 3599 }), rules)).not.toContain('TOO_LONG');
  });

  it("qoida `null` bo'lsa bayroq qo'yilmaydi", () => {
    const rules = rulesWith({ longSessionMinutes: null, accountsPerDevice: null });
    const all = facts({ sessionSeconds: 100000, accountsOnDevice: 50 });

    expect(detectSessionSignals(all, rules)).not.toContain('TOO_LONG');
    expect(detectSessionSignals(all, rules)).not.toContain('MULTI_ACCOUNT_DEVICE');
  });

  it('ROUND_THE_CLOCK — kundagi faol soatlar', () => {
    const rules = rulesWith({ activeHoursPerDay: 20 });

    expect(detectSessionSignals(facts({ activeHoursToday: 20 }), rules)).toContain(
      'ROUND_THE_CLOCK',
    );
    expect(detectSessionSignals(facts({ activeHoursToday: 19 }), rules)).not.toContain(
      'ROUND_THE_CLOCK',
    );
  });

  it('DAILY_CAP — kunlik chegaradan oshgani', () => {
    const rules = rulesWith({}, { maxDailyMinutes: 960 });

    expect(detectSessionSignals(facts({ acceptedSecondsToday: 960 * 60 + 1 }), rules)).toContain(
      'DAILY_CAP',
    );
    // Chegaraga **teng** kun hali oshmagan.
    expect(detectSessionSignals(facts({ acceptedSecondsToday: 960 * 60 }), rules)).not.toContain(
      'DAILY_CAP',
    );
  });

  it('FAST_PAGE_TURN_SHARE — ulush bo‘yicha', () => {
    const rules = rulesWith({ fastPageTurnSharePercent: 50 });

    expect(detectSessionSignals(facts({ pagesClaimed: 10, pagesFast: 5 }), rules)).toContain(
      'FAST_PAGE_TURN_SHARE',
    );
    expect(detectSessionSignals(facts({ pagesClaimed: 10, pagesFast: 4 }), rules)).not.toContain(
      'FAST_PAGE_TURN_SHARE',
    );
    // Sahifa umuman bo'lmasa nolga bo'linmaydi.
    expect(detectSessionSignals(facts({ pagesClaimed: 0, pagesFast: 0 }), rules)).toEqual([]);
  });

  it('MULTI_ACCOUNT_DEVICE va CONCURRENT_DEVICES', () => {
    const rules = rulesWith({ accountsPerDevice: 3 });

    expect(detectSessionSignals(facts({ accountsOnDevice: 3 }), rules)).toContain(
      'MULTI_ACCOUNT_DEVICE',
    );
    expect(detectSessionSignals(facts({ concurrentDeviceSessions: 1 }), rules)).toContain(
      'CONCURRENT_DEVICES',
    );
    expect(
      detectSessionSignals(
        facts({ concurrentDeviceSessions: 1 }),
        rulesWith({ concurrentDevices: false }),
      ),
    ).not.toContain('CONCURRENT_DEVICES');
  });

  it("ro'yxatdan o'tmagan qurilma bayroqlanadi", () => {
    const rules = rulesWith({});

    expect(detectSessionSignals(facts({ deviceRegistered: false }), rules)).toEqual([
      'UNKNOWN_DEVICE',
    ]);
    // Qoida o'chirilgan bo'lsa — yo'q.
    expect(
      detectSessionSignals(facts({ deviceRegistered: false }), rulesWith({ unknownDevice: false })),
    ).toEqual([]);
  });

  it('bir nechta signal birga chiqadi va tartibi barqaror', () => {
    const rules = rulesWith({ longSessionMinutes: 60, activeHoursPerDay: 5 });
    const signals = detectSessionSignals(
      facts({ sessionSeconds: 7200, activeHoursToday: 6, accountsOnDevice: 4 }),
      rules,
    );

    expect(signals).toEqual(['TOO_LONG', 'ROUND_THE_CLOCK', 'MULTI_ACCOUNT_DEVICE']);
  });
});

describe('kun darajasidagi signal kuniga bir marta', () => {
  it("kunda allaqachon qo'yilgan bo'lsa qaytarilmaydi", () => {
    const rules = rulesWith({ accountsPerDevice: 3 });
    const over = { accountsOnDevice: 5, dayFlags: ['MULTI_ACCOUNT_DEVICE'] };

    expect(detectSessionSignals(facts(over), rules)).toEqual([]);
  });

  it('sessiya darajasidagi signal har sessiyada qaytadi', () => {
    const rules = rulesWith({ longSessionMinutes: 60 });
    const over = { sessionSeconds: 7200, dayFlags: ['TOO_LONG'] };

    expect(detectSessionSignals(facts(over), rules)).toEqual(['TOO_LONG']);
  });

  it("boshqa kun bayrog'i to'sqinlik qilmaydi", () => {
    const rules = rulesWith({ accountsPerDevice: 3 });
    const over = { accountsOnDevice: 5, dayFlags: ['BACKGROUND'] };

    expect(detectSessionSignals(facts(over), rules)).toEqual(['MULTI_ACCOUNT_DEVICE']);
  });
});

describe('isFlat — kundagi sessiya uzunliklari', () => {
  it('bir xil uzunlikdagi beshta sessiya — tekis', () => {
    expect(isFlat([600, 600, 600, 600, 600])).toBe(true);
  });

  it('odamga o‘xshagan tarqalish — tekis emas', () => {
    expect(isFlat([600, 920, 445, 1300, 700])).toBe(false);
  });

  it('beshtadan kam sessiya tekshirilmaydi', () => {
    expect(isFlat([600, 600, 600, 600])).toBe(false);
  });

  it('qisqa sessiyalar hisobga olinmaydi', () => {
    // Beshta bir xil, lekin har biri 2 daqiqadan qisqa.
    expect(isFlat([60, 60, 60, 60, 60])).toBe(false);
    // Uzunlari beshtaga yetmaydi.
    expect(isFlat([600, 600, 600, 60, 60, 60])).toBe(false);
  });

  it('5% dan kichik tarqalish tekis deb hisoblanadi', () => {
    expect(isFlat([600, 610, 600, 605, 600])).toBe(true);
    expect(isFlat([600, 700, 600, 605, 600])).toBe(false);
  });
});

describe('detectHeartbeatSignals', () => {
  it('bir daqiqagacha soat farqi bayroqlanmaydi', () => {
    expect(
      detectHeartbeatSignals({ clockAheadSeconds: 60, playbackRate: null }, DEFAULT_ANTI_CHEAT),
    ).toEqual([]);
  });

  it('kelajak vaqt bayroqlanadi', () => {
    expect(
      detectHeartbeatSignals({ clockAheadSeconds: 61, playbackRate: null }, DEFAULT_ANTI_CHEAT),
    ).toEqual(['FUTURE_TIME']);
  });

  it('standart sozlamada tez ijro bayroqlanmaydi', () => {
    // `playbackRateSignal` standart `null`: 2.5× ilova ruxsat
    // beradigan tanlov va uning vaqti allaqachon sanalmaydi.
    expect(
      detectHeartbeatSignals({ clockAheadSeconds: 0, playbackRate: 4 }, DEFAULT_ANTI_CHEAT),
    ).toEqual([]);
  });

  it("chegara qo'yilsa bayroqlanadi", () => {
    const rules = rulesWith({ playbackRateSignal: 3 });

    expect(detectHeartbeatSignals({ clockAheadSeconds: 0, playbackRate: 3.5 }, rules)).toEqual([
      'HIGH_PLAYBACK_RATE',
    ]);
    expect(detectHeartbeatSignals({ clockAheadSeconds: 0, playbackRate: 3 }, rules)).toEqual([]);
  });
});
