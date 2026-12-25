import { DataSource } from 'typeorm';
import { NotificationTemplateService } from '@modules/notifications/notification-template.service';
import { GamificationSettingsService } from './gamification-settings.service';
import { DEFAULT_GOAL_RULES, GoalRules } from './goal-settings';
import { GoalReminderService, recentSlots } from './goal-reminder.service';

/**
 * Kunlik maqsad eslatmasi (mobil feedback #30).
 *
 * Ilgari `reminderEnabled`/`reminderTime` saqlanar, lekin ularni
 * hech kim o'qimasdi — shu servis o'sha bo'shliqni yopadi.
 */
describe('GoalReminderService', () => {
  let query: jest.Mock;
  let send: jest.Mock;
  let rules: GoalRules;
  let service: GoalReminderService;

  /** 2026-11-02 16:00 UTC = Toshkentda 21:00. */
  const at2100 = new Date('2026-11-02T16:00:00.000Z');

  const row = (over: Record<string, unknown> = {}) => ({
    userId: 'u1',
    goalMinutes: 20,
    pendingGoalMinutes: null,
    pendingGoalFrom: null,
    goalSnapshot: null,
    goalMet: false,
    minutesToday: 0,
    bookId: null,
    bookTitle: null,
    chapterIndex: null,
    ...over,
  });

  beforeEach(() => {
    rules = { ...DEFAULT_GOAL_RULES };
    query = jest.fn().mockResolvedValue([]);
    send = jest.fn().mockResolvedValue({ sent: true, pushed: false });
    service = new GoalReminderService(
      { query } as unknown as DataSource,
      { getGoal: async () => rules } as unknown as GamificationSettingsService,
      { send } as unknown as NotificationTemplateService,
    );
  });

  it('Toshkent devor soatini so‘rovga uzatadi', async () => {
    await service.scan(at2100);

    const params = query.mock.calls[0][1] as unknown[];
    // [defaultEnabled, defaultTime, dayKey, slots[], code, dayStart, maxPerDay, limit]
    expect(params[0]).toBe(rules.reminderDefaultEnabled);
    expect(params[1]).toBe(rules.reminderDefaultTime);
    // Oyna: hozirgi va oldingi 4 daqiqa, eng yangisi birinchi.
    expect(params[3]).toEqual(['21:00', '20:59', '20:58', '20:57', '20:56']);
    expect(params[6]).toBe(rules.reminderMaxPerDay);
  });

  it('maqsad bajarilmagan bo‘lsa shablon yuboriladi', async () => {
    query.mockResolvedValue([row({ minutesToday: 8 })]);

    const result = await service.scan(at2100);

    expect(send).toHaveBeenCalledWith('REMINDER_GOAL', 'u1', {
      left: 12,
      goalMinutes: 20,
      minutesToday: 8,
    });
    expect(result).toEqual({ checked: 1, sent: 1 });
  });

  it('maqsad bajarilgan bo‘lsa yuborilmaydi (`skipIfGoalDone`)', async () => {
    // O'lchov — kun yozuvining `goal_met` i, qayta hisoblash emas.
    query.mockResolvedValue([row({ minutesToday: 25, goalMet: true })]);

    const result = await service.scan(at2100);

    expect(send).not.toHaveBeenCalled();
    expect(result).toEqual({ checked: 1, sent: 0 });
  });

  it('`skipIfGoalDone: false` — bajarilgandan keyin ham eslatadi', async () => {
    rules.reminderSkipIfGoalDone = false;
    query.mockResolvedValue([row({ minutesToday: 25, goalMet: true })]);

    await service.scan(at2100);

    // `left` manfiy bo'lmaydi: matnda "-5 daqiqa qoldi" chiqmasin.
    expect(send).toHaveBeenCalledWith('REMINDER_GOAL', 'u1', {
      left: 0,
      goalMinutes: 20,
      minutesToday: 25,
    });
  });

  it('kitob bor bo‘lsa o‘zgaruvchilari uzatiladi (bob 1 dan)', async () => {
    query.mockResolvedValue([
      row({ bookId: 'b1', bookTitle: { uz: 'Shum bola' }, chapterIndex: 2 }),
    ]);

    await service.scan(at2100);

    expect(send.mock.calls[0][2]).toMatchObject({
      bookId: 'b1',
      bookTitle: { uz: 'Shum bola' },
      chapter: 3,
    });
  });

  it('kitobi yo‘q odamga ham eslatma boradi, kitob o‘zgaruvchilarisiz', async () => {
    query.mockResolvedValue([row()]);

    await service.scan(at2100);

    const vars = send.mock.calls[0][2] as Record<string, unknown>;
    expect(vars).not.toHaveProperty('bookId');
    expect(vars).not.toHaveProperty('bookTitle');
    expect(vars).not.toHaveProperty('chapter');
  });

  it('kuni kelgan kutilayotgan maqsad hisobga olinadi', async () => {
    // `pendingGoalFrom` bugun yoki undan oldin — yangi qiymat amal qiladi.
    query.mockResolvedValue([
      row({ goalMinutes: 20, pendingGoalMinutes: 5, pendingGoalFrom: '2026-11-01' }),
    ]);

    await service.scan(at2100);

    expect(send.mock.calls[0][2]).toMatchObject({ goalMinutes: 5, left: 5 });
  });

  it('shablon yubormasa (chegara, opt-out) hisobga olinmaydi', async () => {
    query.mockResolvedValue([row()]);
    send.mockResolvedValue({ sent: false, pushed: false, reason: 'DAILY_LIMIT' });

    expect(await service.scan(at2100)).toEqual({ checked: 1, sent: 0 });
  });

  it('kun surati bor bo‘lsa `left` shundan hisoblanadi', async () => {
    // Admin variantlarni o'zgartirsa ham kun o'z suratiga qarab
    // baholanadi — matndagi "qoldi" ham shu bilan mos bo'lsin.
    query.mockResolvedValue([row({ goalSnapshot: 30, goalMinutes: 20, minutesToday: 10 })]);

    await service.scan(at2100);

    expect(send.mock.calls[0][2]).toMatchObject({ goalMinutes: 30, left: 20 });
  });

  it('yurish cheklangan parallellik bilan hammasini yuboradi', async () => {
    // 25 ta > SEND_CONCURRENCY (10): bo'laklab yuborilsa ham
    // bittasi ham tushib qolmasligi kerak.
    query.mockResolvedValue(
      Array.from({ length: 25 }, (_, i) => row({ userId: `u${i}`, minutesToday: 1 })),
    );

    const result = await service.scan(at2100);

    expect(send).toHaveBeenCalledTimes(25);
    expect(result).toEqual({ checked: 25, sent: 25 });
  });
});

describe('recentSlots', () => {
  it('hozirgi va oldingi daqiqalar, eng yangisi birinchi', () => {
    // 2026-11-02 16:00 UTC = Toshkentda 21:00.
    expect(recentSlots(new Date('2026-11-02T16:00:00.000Z'), 3)).toEqual([
      '21:00',
      '20:59',
      '20:58',
    ]);
  });

  it('yarim tundan o‘tishda ham to‘g‘ri', () => {
    // 19:01 UTC = Toshkentda 00:01.
    expect(recentSlots(new Date('2026-11-02T19:01:00.000Z'), 3)).toEqual([
      '00:01',
      '00:00',
      '23:59',
    ]);
  });
});
