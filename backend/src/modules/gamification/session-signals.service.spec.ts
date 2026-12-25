import { DataSource } from 'typeorm';
import { DEFAULT_ANTI_CHEAT } from './anti-cheat';
import { DEFAULT_AUTO_FLAG_RULES } from './auto-flag-rules';
import { GamificationSettingsService } from './gamification-settings.service';
import { SessionSignalsService } from './session-signals.service';

/**
 * Servisning o'z mantiqi: faktlarni qoidalarga uzatish, bayroq
 * yozish va navbat ochish sharti. Qoidalarning o'zi
 * `anti-cheat-signals.spec.ts` da.
 */
describe('SessionSignalsService', () => {
  const SESSION = '11111111-1111-1111-1111-111111111111';

  const build = (rows: unknown[], auto: Partial<typeof DEFAULT_AUTO_FLAG_RULES> = {}) => {
    const query = jest.fn(async (sql: string, _params?: unknown[]) => {
      // Birinchi so'rov — sessiya boshlanish vaqti (kun oynasi
      // uchun), ikkinchisi — faktlar, keyingisi — `UPDATE`.
      if (sql.includes('SELECT started_at')) {
        return rows.length ? [{ started_at: new Date('2026-11-18T09:00:00Z') }] : [];
      }
      return sql.trim().startsWith('WITH me') ? rows : [];
    });
    const settings = {
      getAntiCheat: jest.fn(async () => ({
        ...DEFAULT_ANTI_CHEAT,
        autoFlagRules: { ...DEFAULT_AUTO_FLAG_RULES, ...auto },
      })),
    } as unknown as GamificationSettingsService;

    const service = new SessionSignalsService(settings, { query } as unknown as DataSource);
    return { service, query };
  };

  const factsRow = (over: Record<string, unknown> = {}) => ({
    session_seconds: 600,
    pages_claimed: 0,
    pages_fast: 0,
    active_hours_today: 2,
    accepted_seconds_today: 3600,
    accounts_on_device: 1,
    device_registered: true,
    concurrent_sessions: 0,
    session_seconds_today: [600],
    day_flags: [],
    ...over,
  });

  it("signal bo'lmasa `UPDATE` ham qilinmaydi", async () => {
    const { service, query } = build([factsRow()]);

    expect(await service.evaluate(SESSION)).toEqual([]);
    // Sessiya vaqti + faktlar; `UPDATE` yo'q.
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('signal topilsa bayroq yoziladi', async () => {
    const { service, query } = build([factsRow({ accounts_on_device: 5 })]);

    expect(await service.evaluate(SESSION)).toEqual(['MULTI_ACCOUNT_DEVICE']);
    const [sql, params] = query.mock.calls[2];
    expect(sql).toContain('UPDATE activity_sessions');
    expect(params).toEqual([SESSION, ['MULTI_ACCOUNT_DEVICE'], true]);
  });

  it('sessiya topilmasa jimgina chiqadi', async () => {
    const { service, query } = build([]);

    expect(await service.evaluate(SESSION)).toEqual([]);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('baza xatosi yutiladi — sessiya yopilishi to‘xtamaydi', async () => {
    const { service } = build([factsRow()]);
    const broken = new SessionSignalsService(
      { getAntiCheat: jest.fn(async () => DEFAULT_ANTI_CHEAT) } as never,
      {
        query: jest.fn(async () => {
          throw new Error('deadlock detected');
        }),
      } as never,
    );

    await expect(broken.evaluate(SESSION)).resolves.toEqual([]);
    await expect(service.evaluate(SESSION)).resolves.toEqual([]);
  });

  describe('append — navbat faqat signal bilan ochiladi', () => {
    it('sabab navbat ochmaydi', async () => {
      const { service, query } = build([]);

      await service.append(SESSION, ['BACKGROUND', 'FAST_PAGE_TURNS']);

      const [, params] = query.mock.calls[0];
      expect(params).toEqual([SESSION, ['BACKGROUND', 'FAST_PAGE_TURNS'], false]);
    });

    it('signal navbat ochadi', async () => {
      const { service, query } = build([]);

      await service.append(SESSION, ['BACKGROUND', 'OFFLINE_BACKFILL']);

      const [, params] = query.mock.calls[0];
      expect(params?.[2]).toBe(true);
    });

    it("bo'sh ro'yxatda so'rov yuborilmaydi", async () => {
      const { service, query } = build([]);

      await service.append(SESSION, []);

      expect(query).not.toHaveBeenCalled();
    });
  });
});
