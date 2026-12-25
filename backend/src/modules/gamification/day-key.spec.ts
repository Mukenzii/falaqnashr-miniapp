import { dayKeyDiff, dayKeyStart, isMonday, nextDayKey, previousDayKey, toDayKey } from './day-key';

/** Toshkent vaqtini UTC `Date` ga o'giradi (+05:00). */
const tashkent = (iso: string) => new Date(`${iso}+05:00`);

describe('toDayKey', () => {
  // Hujjatdagi misol: 14-oktabr 02:30 → 13-oktabr (§3.4/1).
  it('03:00 dan oldingi vaqt oldingi kunga yoziladi', () => {
    expect(toDayKey(tashkent('2026-10-14T02:30:00'))).toBe('2026-10-13');
  });

  it('03:00 dan keyingi vaqt o‘sha kunga', () => {
    expect(toDayKey(tashkent('2026-10-14T03:30:00'))).toBe('2026-10-14');
  });

  it('aniq 03:00 — yangi kun', () => {
    expect(toDayKey(tashkent('2026-10-14T03:00:00'))).toBe('2026-10-14');
  });

  it('kunduzgi vaqt', () => {
    expect(toDayKey(tashkent('2026-10-14T20:30:00'))).toBe('2026-10-14');
  });

  it('yarim tun oldingi kunga qoladi', () => {
    expect(toDayKey(tashkent('2026-10-14T00:00:00'))).toBe('2026-10-13');
  });

  // UTC bilan adashtirmaslik uchun: UTC yarim tunida Toshkentda 05:00.
  it('UTC yarim tuni Toshkent kuniga tushadi', () => {
    expect(toDayKey(new Date('2026-10-14T00:00:00.000Z'))).toBe('2026-10-14');
  });
});

describe('dayKeyStart', () => {
  it('kun 03:00 (Toshkent) da boshlanadi', () => {
    expect(dayKeyStart('2026-10-14').toISOString()).toBe('2026-10-13T22:00:00.000Z');
  });

  it('boshlanish momenti o‘sha kalitni beradi', () => {
    expect(toDayKey(dayKeyStart('2026-10-14'))).toBe('2026-10-14');
  });

  it('bir millisekund oldin — oldingi kun', () => {
    expect(toDayKey(new Date(dayKeyStart('2026-10-14').getTime() - 1))).toBe('2026-10-13');
  });
});

describe('kun kaliti arifmetikasi', () => {
  it('keyingi va oldingi kun', () => {
    expect(nextDayKey('2026-10-14')).toBe('2026-10-15');
    expect(previousDayKey('2026-10-14')).toBe('2026-10-13');
  });

  it('oy chegarasi', () => {
    expect(nextDayKey('2026-10-31')).toBe('2026-11-01');
    expect(previousDayKey('2026-11-01')).toBe('2026-10-31');
  });

  it('yil chegarasi', () => {
    expect(nextDayKey('2026-12-31')).toBe('2027-01-01');
  });

  // Kabisa yili — seriya hisobida kun tashlab ketilmasin.
  it('kabisa kuni', () => {
    expect(nextDayKey('2028-02-28')).toBe('2028-02-29');
    expect(nextDayKey('2028-02-29')).toBe('2028-03-01');
  });

  it('kunlar farqi', () => {
    expect(dayKeyDiff('2026-10-14', '2026-10-15')).toBe(1);
    expect(dayKeyDiff('2026-10-14', '2026-10-14')).toBe(0);
    expect(dayKeyDiff('2026-10-15', '2026-10-14')).toBe(-1);
    expect(dayKeyDiff('2026-10-31', '2026-11-01')).toBe(1);
  });
});

describe('isMonday', () => {
  it('muzlatgich dushanbalari aniqlanadi', () => {
    expect(isMonday('2026-10-12')).toBe(true);
    expect(isMonday('2026-10-13')).toBe(false);
  });
});
