import { periodByKey, periodOf, periodVars, previousPeriod, remainingDays } from './period-key';

/** 03:00 chegarasi: UTC'da 22:00 — keyingi Toshkent kuni. */
function at(iso: string): Date {
  return new Date(iso);
}

describe('periodOf', () => {
  it('hafta dushanbadan boshlanadi va ISO kalit oladi', () => {
    // 2026-10-16 — juma.
    const week = periodOf('WEEK', at('2026-10-16T10:00:00Z'));

    expect(week.startDay).toBe('2026-10-12');
    expect(week.endDay).toBe('2026-10-18');
    expect(week.periodKey).toBe('2026-W42');
    // Davr 03:00 (Toshkent) da almashadi = 22:00 UTC, bir kun oldin.
    expect(week.startsAt.toISOString()).toBe('2026-10-11T22:00:00.000Z');
    expect(week.endsAt.toISOString()).toBe('2026-10-18T22:00:00.000Z');
  });

  it("kun chegarasidan oldingi vaqt o'tgan kunga (va o'tgan haftaga) tushadi", () => {
    // 2026-10-12, Toshkent 02:30 — hali yakshanba "o'qish kuni".
    const week = periodOf('WEEK', at('2026-10-11T21:30:00Z'));

    expect(week.periodKey).toBe('2026-W41');
    expect(week.endDay).toBe('2026-10-11');
  });

  it('yakshanbadan boshlanadigan hafta', () => {
    const week = periodOf('WEEK', at('2026-10-16T10:00:00Z'), 'SUN');

    expect(week.startDay).toBe('2026-10-11');
    expect(week.endDay).toBe('2026-10-17');
  });

  it('oy va yil', () => {
    const month = periodOf('MONTH', at('2026-10-16T10:00:00Z'));
    expect(month).toMatchObject({
      periodKey: '2026-10',
      startDay: '2026-10-01',
      endDay: '2026-10-31',
    });

    const year = periodOf('YEAR', at('2026-10-16T10:00:00Z'));
    expect(year).toMatchObject({
      periodKey: '2026',
      startDay: '2026-01-01',
      endDay: '2026-12-31',
    });
  });

  it('kabisa yilining fevrali 29 kun', () => {
    expect(periodOf('MONTH', at('2028-02-10T10:00:00Z')).endDay).toBe('2028-02-29');
  });

  it('dekabr oyi keyingi yilga oshadi', () => {
    expect(periodOf('MONTH', at('2026-12-10T10:00:00Z')).endDay).toBe('2026-12-31');
  });
});

describe('periodByKey', () => {
  it('kalit bo‘yicha davrni tiklaydi', () => {
    expect(periodByKey('WEEK', '2026-W42')).toMatchObject({
      startDay: '2026-10-12',
      endDay: '2026-10-18',
    });
    expect(periodByKey('MONTH', '2026-02')).toMatchObject({
      startDay: '2026-02-01',
      endDay: '2026-02-28',
    });
    expect(periodByKey('YEAR', '2026')).toMatchObject({ startDay: '2026-01-01' });
  });

  it('har davr uchun aylanma: kalit → davr → kalit', () => {
    for (const key of ['2026-W01', '2026-W42', '2026-W53', '2027-W01', '2025-W52']) {
      const range = periodByKey('WEEK', key);
      if (range) expect(range.periodKey).toBe(key);
    }
  });

  it('mavjud bo‘lmagan yoki buzuq kalit — null', () => {
    expect(periodByKey('WEEK', '2026-W54')).toBeNull();
    expect(periodByKey('WEEK', '2026-W00')).toBeNull();
    // 2025 yilda 53-hafta yo'q (2025-12-29 allaqachon 2026-W01).
    expect(periodByKey('WEEK', '2025-W53')).toBeNull();
    expect(periodByKey('MONTH', '2026-13')).toBeNull();
    expect(periodByKey('MONTH', '2026-1')).toBeNull();
    expect(periodByKey('YEAR', '26')).toBeNull();
    expect(periodByKey('YEAR', "2026'; DROP TABLE")).toBeNull();
  });
});

describe('yakshanbadan boshlanadigan hafta (weekStartsOn: SUN)', () => {
  it('kalit aylanmasi buzilmaydi — har hafta uchun', () => {
    // 2026-yilning har kuni: kalit → davr → kalit.
    for (let day = 0; day < 365; day += 1) {
      const instant = new Date(Date.UTC(2026, 0, 1 + day, 7));
      const range = periodOf('WEEK', instant, 'SUN');
      const back = periodByKey('WEEK', range.periodKey, 'SUN');

      expect(back).not.toBeNull();
      expect(back!.startDay).toBe(range.startDay);
    }
  });

  it('hafta yakshanbadan boshlanadi', () => {
    const week = periodOf('WEEK', at('2026-10-16T07:00:00Z'), 'SUN');

    expect(week.startDay).toBe('2026-10-11');
    expect(new Date(`${week.startDay}T00:00:00Z`).getUTCDay()).toBe(0);
  });
});

describe('davr kaliti yil chegarasi', () => {
  it('Postgres qabul qilmaydigan yil rad etiladi', () => {
    expect(periodByKey('YEAR', '0000')).toBeNull();
    expect(periodByKey('MONTH', '0000-01')).toBeNull();
    expect(periodByKey('WEEK', '0000-W01')).toBeNull();
    expect(periodByKey('YEAR', '9999')).toBeNull();
  });

  it('oqilona oraliqdagi yil qabul qilinadi', () => {
    expect(periodByKey('YEAR', '2026')).not.toBeNull();
    expect(periodByKey('YEAR', '2020')).not.toBeNull();
  });
});

describe('previousPeriod', () => {
  it('oldingi hafta, oy va yil', () => {
    expect(previousPeriod(periodOf('WEEK', at('2026-10-16T10:00:00Z'))).periodKey).toBe('2026-W41');
    expect(previousPeriod(periodOf('MONTH', at('2026-01-16T10:00:00Z'))).periodKey).toBe('2025-12');
    expect(previousPeriod(periodOf('YEAR', at('2026-01-16T10:00:00Z'))).periodKey).toBe('2025');
  });
});

describe('remainingDays', () => {
  it('bugungi kun ham sanaladi', () => {
    const week = periodOf('WEEK', at('2026-10-16T10:00:00Z'));

    // 16, 17, 18 — uch kun.
    expect(remainingDays(week, at('2026-10-16T10:00:00Z'))).toBe(3);
    expect(remainingDays(week, at('2026-10-18T10:00:00Z'))).toBe(1);
  });

  it('tugagan davrda nol', () => {
    const week = periodOf('WEEK', at('2026-10-16T10:00:00Z'));

    expect(remainingDays(week, at('2026-11-01T10:00:00Z'))).toBe(0);
  });
});

describe('periodVars', () => {
  it('oy nomi tanlangan tilda', () => {
    const month = periodOf('MONTH', at('2026-10-16T10:00:00Z'));

    expect(periodVars(month, 'uz')).toMatchObject({
      month: 'Oktabr',
      MONTH: 'OKTABR',
      year: '2026',
    });
    expect(periodVars(month, 'ru').month).toBe('Октябрь');
    expect(periodVars(month, 'en').MONTH).toBe('OCTOBER');
    // Noma'lum til — o'zbekcha.
    expect(periodVars(month, 'de').month).toBe('Oktabr');
  });

  it('haftada {week} va ISO hafta yili', () => {
    const week = periodOf('WEEK', at('2026-10-16T10:00:00Z'));

    expect(periodVars(week, 'uz')).toMatchObject({ week: '42', year: '2026' });
  });
});

/**
 * Yil chegarasidagi ISO haftalar — eng chalkash joy: 1-yanvar
 * o'tgan yilning 52/53-haftasiga, 31-dekabr esa keyingi yilning
 * 1-haftasiga tushishi mumkin. Jadval mustaqil manbadan
 * (Python `date.isocalendar()`) olingan.
 */
const ISO_BOUNDARIES: readonly (readonly [string, string])[] = [
  ['2024-01-01', '2024-W01'],
  ['2024-01-02', '2024-W01'],
  ['2024-01-03', '2024-W01'],
  ['2024-01-04', '2024-W01'],
  ['2024-01-05', '2024-W01'],
  ['2024-01-06', '2024-W01'],
  ['2024-01-07', '2024-W01'],
  ['2024-12-25', '2024-W52'],
  ['2024-12-26', '2024-W52'],
  ['2024-12-27', '2024-W52'],
  ['2024-12-28', '2024-W52'],
  ['2024-12-29', '2024-W52'],
  ['2024-12-30', '2025-W01'],
  ['2024-12-31', '2025-W01'],
  ['2025-01-01', '2025-W01'],
  ['2025-01-02', '2025-W01'],
  ['2025-01-03', '2025-W01'],
  ['2025-01-04', '2025-W01'],
  ['2025-01-05', '2025-W01'],
  ['2025-01-06', '2025-W02'],
  ['2025-01-07', '2025-W02'],
  ['2025-12-25', '2025-W52'],
  ['2025-12-26', '2025-W52'],
  ['2025-12-27', '2025-W52'],
  ['2025-12-28', '2025-W52'],
  ['2025-12-29', '2026-W01'],
  ['2025-12-30', '2026-W01'],
  ['2025-12-31', '2026-W01'],
  ['2026-01-01', '2026-W01'],
  ['2026-01-02', '2026-W01'],
  ['2026-01-03', '2026-W01'],
  ['2026-01-04', '2026-W01'],
  ['2026-01-05', '2026-W02'],
  ['2026-01-06', '2026-W02'],
  ['2026-01-07', '2026-W02'],
  ['2026-12-25', '2026-W52'],
  ['2026-12-26', '2026-W52'],
  ['2026-12-27', '2026-W52'],
  ['2026-12-28', '2026-W53'],
  ['2026-12-29', '2026-W53'],
  ['2026-12-30', '2026-W53'],
  ['2026-12-31', '2026-W53'],
  ['2027-01-01', '2026-W53'],
  ['2027-01-02', '2026-W53'],
  ['2027-01-03', '2026-W53'],
  ['2027-01-04', '2027-W01'],
  ['2027-01-05', '2027-W01'],
  ['2027-01-06', '2027-W01'],
  ['2027-01-07', '2027-W01'],
  ['2027-12-25', '2027-W51'],
  ['2027-12-26', '2027-W51'],
  ['2027-12-27', '2027-W52'],
  ['2027-12-28', '2027-W52'],
  ['2027-12-29', '2027-W52'],
  ['2027-12-30', '2027-W52'],
  ['2027-12-31', '2027-W52'],
  ['2028-01-01', '2027-W52'],
  ['2028-01-02', '2027-W52'],
  ['2028-01-03', '2028-W01'],
  ['2028-01-04', '2028-W01'],
  ['2028-01-05', '2028-W01'],
  ['2028-01-06', '2028-W01'],
  ['2028-01-07', '2028-W01'],
  ['2028-12-25', '2028-W52'],
  ['2028-12-26', '2028-W52'],
  ['2028-12-27', '2028-W52'],
  ['2028-12-28', '2028-W52'],
  ['2028-12-29', '2028-W52'],
  ['2028-12-30', '2028-W52'],
  ['2028-12-31', '2028-W52'],
  ['2029-01-01', '2029-W01'],
  ['2029-01-02', '2029-W01'],
  ['2029-01-03', '2029-W01'],
  ['2029-01-04', '2029-W01'],
  ['2029-01-05', '2029-W01'],
  ['2029-01-06', '2029-W01'],
  ['2029-01-07', '2029-W01'],
  ['2029-12-25', '2029-W52'],
  ['2029-12-26', '2029-W52'],
  ['2029-12-27', '2029-W52'],
  ['2029-12-28', '2029-W52'],
  ['2029-12-29', '2029-W52'],
  ['2029-12-30', '2029-W52'],
  ['2029-12-31', '2030-W01'],
  ['2030-01-01', '2030-W01'],
  ['2030-01-02', '2030-W01'],
  ['2030-01-03', '2030-W01'],
  ['2030-01-04', '2030-W01'],
  ['2030-01-05', '2030-W01'],
  ['2030-01-06', '2030-W01'],
  ['2030-01-07', '2030-W02'],
  ['2030-12-25', '2030-W52'],
  ['2030-12-26', '2030-W52'],
  ['2030-12-27', '2030-W52'],
  ['2030-12-28', '2030-W52'],
  ['2030-12-29', '2030-W52'],
  ['2030-12-30', '2031-W01'],
  ['2030-12-31', '2031-W01'],
  ['2031-01-01', '2031-W01'],
  ['2031-01-02', '2031-W01'],
  ['2031-01-03', '2031-W01'],
  ['2031-01-04', '2031-W01'],
  ['2031-01-05', '2031-W01'],
  ['2031-01-06', '2031-W02'],
  ['2031-01-07', '2031-W02'],
  ['2031-12-25', '2031-W52'],
  ['2031-12-26', '2031-W52'],
  ['2031-12-27', '2031-W52'],
  ['2031-12-28', '2031-W52'],
  ['2031-12-29', '2032-W01'],
  ['2031-12-30', '2032-W01'],
  ['2031-12-31', '2032-W01'],
  ['2032-01-01', '2032-W01'],
  ['2032-01-02', '2032-W01'],
  ['2032-01-03', '2032-W01'],
  ['2032-01-04', '2032-W01'],
  ['2032-01-05', '2032-W02'],
  ['2032-01-06', '2032-W02'],
  ['2032-01-07', '2032-W02'],
  ['2032-12-25', '2032-W52'],
  ['2032-12-26', '2032-W52'],
  ['2032-12-27', '2032-W53'],
  ['2032-12-28', '2032-W53'],
  ['2032-12-29', '2032-W53'],
  ['2032-12-30', '2032-W53'],
  ['2032-12-31', '2032-W53'],
];

describe('ISO hafta chegaralari', () => {
  it.each(ISO_BOUNDARIES)('%s → %s', (day, expected) => {
    // Kun kaliti aynan shu sana bo'lishi uchun Toshkent tushi.
    expect(periodOf('WEEK', new Date(`${day}T07:00:00Z`)).periodKey).toBe(expected);
  });
});
