import { DataSource } from 'typeorm';
import { config as loadEnv } from 'dotenv';
import { User } from '@modules/users/entities/user.entity';
import { PaginationDto } from '@common/dto';
import { AcornLedger } from './acorn-ledger.entity';
import { ActivitySession } from './activity-session.entity';
import { UserBadge } from './user-badge.entity';
import { AdminGamificationService } from './admin-gamification.service';
import { SessionReviewStatus } from './session-review.enum';
import { AdminSessionFilterDto } from './dto/admin-gamification.dto';

loadEnv();

/**
 * Anti-cheat sessiya ko'rib chiqish — haqiqiy bazada.
 *
 * Nega mock yetmaydi: ro'yxat qo'lda yozilgan SQL (bayroq
 * massivi, sana oralig'i, bo'shliqsiz telefon qidiruvi), qaror
 * esa `activity_sessions` va `acorn_ledger` orasidagi
 * kelishuvda. Mock'da filtrlar umuman sinalmasdi.
 *
 * **Bu fayl `npm test` ga kirmaydi** — `npm run test:db`.
 */
const ADMIN = '00000000-0000-4000-8000-00000011a001';
const USERS = {
  flagged: '00000000-0000-4000-8000-00000011a002',
  clean: '00000000-0000-4000-8000-00000011a003',
};
const IDS = [ADMIN, ...Object.values(USERS)];

describe('Sessiya ko‘rib chiqish (baza bilan)', () => {
  let dataSource: DataSource;
  let service: AdminGamificationService;
  let available = true;
  let bookId: string;

  const audit = { record: jest.fn() };

  beforeAll(async () => {
    if (process.env.ALLOW_DB_SPEC !== '1' || process.env.NODE_ENV === 'production') {
      available = false;
      return;
    }

    dataSource = new DataSource({
      type: 'postgres',
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT ?? 5432),
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      entities: ['src/**/*.entity.ts'],
      synchronize: false,
    });

    try {
      await dataSource.initialize();
    } catch (error) {
      console.error('Bazaga ulanib bo‘lmadi — test o‘tkazib yuborildi:', error);
      available = false;
      return;
    }

    const [book] = await dataSource.query(
      `SELECT id FROM books WHERE status = 'PUBLISHED' AND deleted_at IS NULL LIMIT 1`,
    );
    if (!book) {
      console.warn('Chop etilgan kitob yo‘q — test o‘tkazib yuborildi.');
      available = false;
      return;
    }
    bookId = book.id;

    const names = ['Admin', 'Gulnora Mirzayeva', 'Toza Foydalanuvchi'];
    for (const [index, id] of IDS.entries()) {
      await dataSource.query(
        `INSERT INTO users (id, phone, "fullName", role, "isActive", created_at, updated_at)
         VALUES ($1, $2, $3, 'USER', true, now(), now())
         ON CONFLICT (id) DO NOTHING`,
        [id, `+9989390123${40 + index}`, names[index]],
      );
    }

    service = new AdminGamificationService(
      {} as never,
      { lock: jest.fn() } as never,
      {} as never,
      {} as never,
      {} as never,
      { reverseSession: jest.fn(async () => ({ entries: 2, acorns: 70 })) } as never,
      dataSource.getRepository(AcornLedger),
      dataSource.getRepository(User),
      dataSource.getRepository(UserBadge),
      dataSource.getRepository(ActivitySession),
      // `UserReward`, `Friendship`, `LeaderboardService` — faqat karta
      // (`card`) uchun; bu test sessiya ko'rigini tekshiradi.
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      audit as never,
      dataSource,
    );
  });

  afterAll(async () => {
    if (!dataSource?.isInitialized) return;
    await cleanup();
    await dataSource.query('DELETE FROM users WHERE id = ANY($1)', [IDS]);
    await dataSource.destroy();
  });

  async function cleanup() {
    await dataSource.query('DELETE FROM activity_sessions WHERE user_id = ANY($1)', [IDS]);
    await dataSource.query('DELETE FROM user_gamification WHERE user_id = ANY($1)', [IDS]);
  }

  beforeEach(async () => {
    if (!available) return;
    await cleanup();
    audit.record.mockClear();
  });

  const skipIfNoDb = () => {
    if (!available) console.warn('ALLOW_DB_SPEC=1 berilmagan — test o‘tkazib yuborildi.');
    return !available;
  };

  async function seedSession(over: {
    userId: string;
    flags?: string[];
    status?: SessionReviewStatus | null;
    format?: 'EBOOK' | 'AUDIO';
    daysAgo?: number;
  }): Promise<string> {
    const [row] = await dataSource.query(
      `INSERT INTO activity_sessions
         (user_id, client_session_id, book_id, format, started_at, raw_seconds,
          accepted_seconds, acorns_earned, flags, review_status)
       VALUES ($1, $2, $3, $4, now() - ($5 || ' days')::interval, 600, 600, 70,
               $6::text[], $7)
       RETURNING id`,
      [
        over.userId,
        `rev-${Math.random()}`,
        bookId,
        over.format ?? 'EBOOK',
        String(over.daysAgo ?? 0),
        over.flags ?? [],
        over.status ?? null,
      ],
    );
    return row.id;
  }

  function filter(over: Partial<AdminSessionFilterDto> = {}): AdminSessionFilterDto {
    return Object.assign(new PaginationDto(), { page: 1, limit: 50 }, over);
  }

  describe('ro‘yxat', () => {
    it('`flagged` faqat bayroqlilarni qoldiradi', async () => {
      if (skipIfNoDb()) return;
      const flagged = await seedSession({
        userId: USERS.flagged,
        flags: ['TOO_LONG'],
        status: SessionReviewStatus.OPEN,
      });
      await seedSession({ userId: USERS.clean });

      const list = await service.listSessions(filter({ flagged: true, userId: USERS.flagged }));

      expect(list.items.map((item) => item.id)).toEqual([flagged]);
      expect(list.items[0].flags).toEqual(['TOO_LONG']);
      expect(list.items[0].user.fullName).toBe('Gulnora Mirzayeva');
    });

    it('holat bo‘yicha filtrlanadi', async () => {
      if (skipIfNoDb()) return;
      await seedSession({
        userId: USERS.flagged,
        flags: ['TOO_LONG'],
        status: SessionReviewStatus.OPEN,
      });
      await seedSession({
        userId: USERS.flagged,
        flags: ['TOO_LONG'],
        status: SessionReviewStatus.DISMISSED,
      });

      const open = await service.listSessions(
        filter({ userId: USERS.flagged, reviewStatus: SessionReviewStatus.OPEN }),
      );
      expect(open.meta.total).toBe(1);
    });

    it('bitta bayroq kodi bo‘yicha filtrlanadi', async () => {
      if (skipIfNoDb()) return;
      await seedSession({ userId: USERS.flagged, flags: ['TOO_LONG', 'FAST_PAGE_TURNS'] });
      await seedSession({ userId: USERS.flagged, flags: ['ROUND_THE_CLOCK'] });

      const list = await service.listSessions(
        filter({ userId: USERS.flagged, flag: 'FAST_PAGE_TURNS' }),
      );
      expect(list.meta.total).toBe(1);
    });

    it('sana oralig‘i oxirgi kunni ham qamraydi', async () => {
      if (skipIfNoDb()) return;
      await seedSession({ userId: USERS.flagged, daysAgo: 3 });
      const day = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      // `<= kun` bo'lsa o'sha kunning o'zi tushib qolardi
      // (vaqti 00:00 dan katta).
      const list = await service.listSessions(
        filter({ userId: USERS.flagged, dateFrom: day, dateTo: day }),
      );
      expect(list.meta.total).toBe(1);
    });

    it('sana filtri Toshkent kun chegarasini hurmat qiladi', async () => {
      if (skipIfNoDb()) return;
      // Kun 03:00 da almashadi: 02:00 dagi sessiya — **oldingi**
      // kunning o'qishi. `::date` baza mintaqasida hisoblansa,
      // UTC serverda u boshqa kunga tushib ketardi.
      const [row] = await dataSource.query(
        `INSERT INTO activity_sessions
           (user_id, client_session_id, book_id, format, started_at, raw_seconds,
            accepted_seconds, acorns_earned, flags)
         VALUES ($1, $2, $3, 'EBOOK', '2026-03-15T21:30:00Z', 600, 600, 10, '{}'::text[])
         RETURNING id`,
        [USERS.flagged, `tz-${Math.random()}`, bookId],
      );

      // 2026-03-15T21:30Z = Toshkentda 16-mart 02:30 → o'qish
      // kuni 15-mart.
      const onDay = await service.listSessions(
        filter({ userId: USERS.flagged, dateFrom: '2026-03-15', dateTo: '2026-03-15' }),
      );
      expect(onDay.items.map((item) => item.id)).toContain(row.id);

      const nextDay = await service.listSessions(
        filter({ userId: USERS.flagged, dateFrom: '2026-03-16', dateTo: '2026-03-16' }),
      );
      expect(nextDay.items.map((item) => item.id)).not.toContain(row.id);
    });

    it('telefon bo‘shliqlarsiz solishtiriladi', async () => {
      if (skipIfNoDb()) return;
      await seedSession({ userId: USERS.flagged, flags: ['TOO_LONG'] });

      const list = await service.listSessions(filter({ search: '+998 939 0123 41' }));

      expect(list.items.some((item) => item.user.id === USERS.flagged)).toBe(true);
    });
  });

  describe('anti-cheat ro‘yxati', () => {
    function usersFilter(over: Record<string, unknown> = {}) {
      return Object.assign(new PaginationDto(), { page: 1, limit: 50 }, over) as never;
    }

    it('bayroqli sessiyasi borlar va kuzatuvdagilar birga chiqadi', async () => {
      if (skipIfNoDb()) return;
      await seedSession({
        userId: USERS.flagged,
        flags: ['TOO_LONG', 'ROUND_THE_CLOCK'],
        status: SessionReviewStatus.OPEN,
      });
      // Kuzatuvdagi, lekin bayroqsiz foydalanuvchi ham
      // ro'yxatda bo'lishi kerak — kuzatuvning maqsadi shu.
      await dataSource.query(
        `INSERT INTO user_gamification (user_id, watched_at) VALUES ($1, now())
         ON CONFLICT (user_id) DO UPDATE SET watched_at = now()`,
        [USERS.clean],
      );

      const list = await service.antiCheatUsers(usersFilter());
      const byId = new Map(list.items.map((item) => [item.user.id, item]));

      expect(byId.get(USERS.flagged)?.openCases).toBe(1);
      expect(byId.get(USERS.flagged)?.topFlags.sort()).toEqual(['ROUND_THE_CLOCK', 'TOO_LONG']);
      expect(byId.get(USERS.clean)?.watched).toBe(true);
      expect(byId.get(USERS.clean)?.openCases).toBe(0);
    });

    it('`hasOpen` faqat ochiq ishi borlarni qoldiradi', async () => {
      if (skipIfNoDb()) return;
      await seedSession({
        userId: USERS.flagged,
        flags: ['TOO_LONG'],
        status: SessionReviewStatus.DISMISSED,
      });

      const list = await service.antiCheatUsers(usersFilter({ hasOpen: true }));

      expect(list.items.some((item) => item.user.id === USERS.flagged)).toBe(false);
    });

    it('muddati o‘tgan chetlatish “chetlatilgan” deb ko‘rsatilmaydi', async () => {
      if (skipIfNoDb()) return;
      await seedSession({ userId: USERS.flagged, flags: ['TOO_LONG'] });
      await dataSource.query(
        `INSERT INTO user_gamification (user_id, leaderboard_ban_global, leaderboard_ban_until)
         VALUES ($1, true, CURRENT_DATE - 1)
         ON CONFLICT (user_id) DO UPDATE
            SET leaderboard_ban_global = true, leaderboard_ban_until = CURRENT_DATE - 1`,
        [USERS.flagged],
      );

      const list = await service.antiCheatUsers(usersFilter());
      const row = list.items.find((item) => item.user.id === USERS.flagged);

      // Reyting ham, foydalanuvchi kartasi ham uni kuchda emas
      // deb hisoblaydi — ro'yxat ham shunday bo'lishi kerak,
      // aks holda operator hech kimni chetlatmay qo'yardi.
      expect(row?.leaderboardBanned).toBe(false);
    });

    it('xulosa ochiq ishlar va qaytarilgan yong‘oqni sanaydi', async () => {
      if (skipIfNoDb()) return;
      await seedSession({
        userId: USERS.flagged,
        flags: ['TOO_LONG'],
        status: SessionReviewStatus.OPEN,
      });

      const summary = await service.antiCheatSummary();

      expect(summary.openCases).toBeGreaterThanOrEqual(1);
      expect(summary.flaggedLast24h).toBeGreaterThanOrEqual(1);
      expect(typeof summary.acornsRevokedLast30d).toBe('number');
    });
  });

  describe('qaror', () => {
    it('“normal” deb belgilash yong‘oqqa tegmaydi', async () => {
      if (skipIfNoDb()) return;
      const id = await seedSession({
        userId: USERS.flagged,
        flags: ['TOO_LONG'],
        status: SessionReviewStatus.OPEN,
      });

      const result = await service.dismissSession(id, ADMIN, 'Uzun audio — normal');

      expect(result.reviewStatus).toBe(SessionReviewStatus.DISMISSED);
      expect(result.acornsEarned).toBe(70);
      expect(result.acornsRevoked).toBe(0);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'SESSION_DISMISS' }),
      );
    });

    it('hal qilingan ishni qayta “normal” qilib bo‘lmaydi', async () => {
      if (skipIfNoDb()) return;
      const id = await seedSession({
        userId: USERS.flagged,
        flags: ['TOO_LONG'],
        status: SessionReviewStatus.DISMISSED,
      });

      await expect(service.dismissSession(id, ADMIN, 'Yana normal')).rejects.toThrow(
        'gamification.session_not_open',
      );
    });

    it('bekor qilish holatni `CONFIRMED` qiladi va miqdorni yozadi', async () => {
      if (skipIfNoDb()) return;
      const id = await seedSession({
        userId: USERS.flagged,
        flags: ['FAST_PAGE_TURNS'],
        status: SessionReviewStatus.OPEN,
      });

      const result = await service.revokeSession(id, ADMIN, {
        reason: 'Sahifalar 2 soniyada varaqlangan',
      });

      expect(result.acornsRevoked).toBe(70);
      expect(result.session.reviewStatus).toBe(SessionReviewStatus.CONFIRMED);
      expect(result.session.acornsRevoked).toBe(70);
    });

    it('o‘tmishdagi chetlatish muddati yong‘oqqa tegmasdan rad etiladi', async () => {
      if (skipIfNoDb()) return;
      const id = await seedSession({
        userId: USERS.flagged,
        flags: ['TOO_LONG'],
        status: SessionReviewStatus.OPEN,
      });

      // Tekshiruv **tranzaksiyadan oldin**: aks holda yong'oq
      // qaytarilib, so'rov xato bilan tugar va operator qayta
      // urinsa `session_already_confirmed` olardi — chetlatish
      // esa hech qachon qo'llanmasdi.
      await expect(
        service.revokeSession(id, ADMIN, {
          reason: 'Shubhali faollik',
          leaderboardBan: { global: true, until: '2020-01-01' },
        }),
      ).rejects.toThrow('gamification.ban_until_in_past');

      const [row] = await dataSource.query(
        `SELECT review_status, acorns_revoked FROM activity_sessions WHERE id = $1`,
        [id],
      );
      expect(row.review_status).toBe(SessionReviewStatus.OPEN);
      expect(row.acorns_revoked).toBe(0);
    });

    it('bekor qilingan ishni “normal” deb yopib bo‘lmaydi', async () => {
      if (skipIfNoDb()) return;
      const id = await seedSession({
        userId: USERS.flagged,
        flags: ['TOO_LONG'],
        status: SessionReviewStatus.OPEN,
      });
      await service.revokeSession(id, ADMIN, { reason: 'Shubhali faollik' });

      // Shartli yangilash: aks holda "normal" yozuvi bekor
      // qilishni bosib ketar va yong'oq ledgerdan ketgan holda
      // ish "normal" bo'lib ko'rinardi.
      await expect(service.dismissSession(id, ADMIN, 'Aslida normal')).rejects.toThrow(
        'gamification.session_not_open',
      );

      const [row] = await dataSource.query(
        `SELECT review_status, acorns_revoked FROM activity_sessions WHERE id = $1`,
        [id],
      );
      expect(row.review_status).toBe(SessionReviewStatus.CONFIRMED);
      expect(row.acorns_revoked).toBe(70);
    });

    it('ikkinchi marta bekor qilib bo‘lmaydi', async () => {
      if (skipIfNoDb()) return;
      const id = await seedSession({
        userId: USERS.flagged,
        flags: ['FAST_PAGE_TURNS'],
        status: SessionReviewStatus.CONFIRMED,
      });

      await expect(
        service.revokeSession(id, ADMIN, { reason: 'Yana bekor qilaman' }),
      ).rejects.toThrow('gamification.session_already_confirmed');
    });
  });
});
