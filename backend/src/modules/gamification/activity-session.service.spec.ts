import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { ActivitySessionService } from './activity-session.service';
import { SessionClosedBy } from './activity-session.entity';
import { DEFAULT_ANTI_CHEAT } from './anti-cheat';
import { DEFAULT_GOAL_RULES } from './goal-settings';

const T0 = Date.parse('2026-10-14T20:30:00+05:00');

function makeSession(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sess-1',
    userId: 'user-1',
    clientSessionId: 'client-1',
    bookId: 'book-1',
    editionId: null,
    format: BookFormat.EBOOK,
    startedAt: new Date(T0),
    endedAt: null,
    lastHeartbeatAt: null,
    accessCheckedAt: new Date(T0),
    lastSeq: 0,
    rawSeconds: 0,
    acceptedSeconds: 0,
    pagesValid: 0,
    startPercent: null,
    endPercent: null,
    flags: [],
    ...overrides,
  };
}

/** `coveredRanges` so'rovining mock'i. */
function coveredQuery(rows: Array<{ fromAt: Date; toAt: Date }>) {
  return {
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getRawMany: jest.fn().mockResolvedValue(rows),
  };
}

function heartbeat(overrides: Record<string, unknown> = {}) {
  return {
    seq: 1,
    sentAt: new Date(T0 + 60_000).toISOString(),
    interval: {
      from: new Date(T0).toISOString(),
      to: new Date(T0 + 60_000).toISOString(),
    },
    ebook: { pageTurns: [5000, 30_000, 55_000] },
    app: { foreground: true },
    ...overrides,
  } as never;
}

describe('ActivitySessionService', () => {
  let service: ActivitySessionService;
  let sessions: any;
  let daily: any;
  let books: any;
  let users: any;
  let editions: any;
  let progress: any;
  let access: any;
  let dataSource: any;
  let manager: any;
  let rulesEngine: any;
  let levelService: any;
  let badgesService: any;
  let grantService: any;
  let ledger: any;
  let celebrations: any;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(T0 + 60_000));

    sessions = {
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      // `update` natijasi `affected` bilan: timeout yopilishi
      // yakuniy qoidalarni faqat biz yopgan sessiya uchun chaqiradi.
      create: jest.fn((dto) => ({ id: 'sess-1', ...dto })),
      save: jest.fn((entity) => Promise.resolve({ id: 'sess-1', ...entity })),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    daily = { findOne: jest.fn().mockResolvedValue(null) };
    books = { findOne: jest.fn().mockResolvedValue({ id: 'book-1' }) };
    users = { findOne: jest.fn().mockResolvedValue({ id: 'user-1', createdAt: new Date(0) }) };
    editions = { findOne: jest.fn().mockResolvedValue({ id: 'edition-1' }) };
    progress = { find: jest.fn().mockResolvedValue([]) };
    access = { resolveAccess: jest.fn().mockResolvedValue({ allowed: true }) };
    manager = {
      insert: jest.fn().mockResolvedValue(undefined),
      update: jest.fn().mockResolvedValue(undefined),
      query: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(() => coveredQuery([])),
    };
    dataSource = {
      transaction: jest.fn((run: any) => run(manager)),
      getRepository: jest.fn(() => ({ findOne: jest.fn().mockResolvedValue(null) })),
    };
    rulesEngine = {
      awardChapters: jest.fn().mockResolvedValue(0),
      awardBookFinished: jest.fn().mockResolvedValue({ acorns: 0, celebrations: [] }),
      applyActivity: jest.fn().mockResolvedValue({
        acornsEarned: 0,
        celebrations: [],
        minutesToday: 0,
        goalMinutes: 20,
        goalReached: false,
        streakCurrent: 0,
      }),
    };
    levelService = { checkLevelUp: jest.fn().mockResolvedValue([]) };
    badgesService = { unlock: jest.fn().mockResolvedValue([]) };
    grantService = { grantEarned: jest.fn().mockResolvedValue([]) };
    ledger = { balance: jest.fn().mockResolvedValue(0) };
    celebrations = { pending: jest.fn().mockResolvedValue([]) };

    service = new ActivitySessionService(
      sessions,
      daily,
      books,
      users,
      editions,
      progress,
      access,
      {
        getAntiCheat: jest.fn().mockResolvedValue(DEFAULT_ANTI_CHEAT),
        // `todaySummary` surati yo'q kunda amaldagi maqsadni shu
        // qoidalardan hisoblaydi (#15).
        getGoal: jest.fn().mockResolvedValue(DEFAULT_GOAL_RULES),
      } as never,
      rulesEngine,
      levelService,
      badgesService,
      grantService,
      ledger,
      celebrations,
      // Signal servisi: bu testlar vaqt hisobini tekshiradi,
      // bayroq yozish esa alohida spec'da.
      { evaluate: jest.fn(async () => []), append: jest.fn(async () => undefined) } as never,
      dataSource,
    );
  });

  afterEach(() => jest.useRealTimers());

  const createDto = {
    clientSessionId: 'client-1',
    bookId: 'book-1',
    format: BookFormat.EBOOK,
    startedAt: new Date(T0).toISOString(),
  } as never;

  describe('create', () => {
    it("clientSessionId bo'yicha idempotent — ikkinchi so'rov yangi sessiya ochmaydi", async () => {
      sessions.findOne.mockResolvedValue({ id: 'sess-1' });

      const result = await service.create('user-1', createDto);

      expect(result.sessionId).toBe('sess-1');
      expect(sessions.save).not.toHaveBeenCalled();
    });

    it("ruxsat yo'q kitobga sessiya ochilmaydi (preview hisoblanmaydi)", async () => {
      sessions.findOne.mockResolvedValue(null);
      access.resolveAccess.mockResolvedValue({ allowed: false });

      await expect(service.create('user-1', createDto)).rejects.toThrow(ForbiddenException);
    });

    it('kirish tekshiruvi idempotentlik qisqa tutashuvidan oldin bajariladi', async () => {
      // Obunasi tugagan odam eski `clientSessionId` ni qayta
      // yuborib tekshiruvni chetlab o'tmasin.
      sessions.findOne.mockResolvedValue({ id: 'sess-1', endedAt: null });
      access.resolveAccess.mockResolvedValue({ allowed: false });

      await expect(service.create('user-1', createDto)).rejects.toThrow(ForbiddenException);
    });

    it('yopilgan sessiyaning id si qaytarilmaydi — 409', async () => {
      // Aks holda ilova o'lik id bilan qolib, har heartbeat'da 409
      // olardi va sababini bilmasdi.
      sessions.findOne.mockResolvedValue({ id: 'sess-1', endedAt: new Date(T0) });

      await expect(service.create('user-1', createDto)).rejects.toThrow(ConflictException);
    });

    it('unikal indeks konflikti 500 bermaydi — mavjud sessiya qaytadi', async () => {
      sessions.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValue({ id: 'sess-1', endedAt: null });
      sessions.save.mockRejectedValue(Object.assign(new Error('duplicate'), { code: '23505' }));

      const result = await service.create('user-1', createDto);

      expect(result.sessionId).toBe('sess-1');
    });

    it('24 soatdan eski startedAt bilan sessiya ochilmaydi', async () => {
      const old = new Date(T0 - 3 * 24 * 60 * 60 * 1000).toISOString();

      await expect(
        service.create('user-1', { ...(createDto as object), startedAt: old } as never),
      ).rejects.toThrow(BadRequestException);
    });

    it('saqlangan progress mijoz yuborgan past foizni bosib ketadi', async () => {
      // Q18: v2 dan oldin kitobni tugatgan odam
      // `startPosition: { percent: 0 }` yuborib mukofotni ocha
      // olmasligi kerak.
      sessions.findOne.mockResolvedValue(null);
      progress.find.mockResolvedValue([{ percent: 98 }]);

      await service.create('user-1', {
        ...(createDto as object),
        startPosition: { percent: 0 },
      } as never);

      expect(sessions.create).toHaveBeenCalledWith(expect.objectContaining({ startPercent: 98 }));
    });

    it('ikkala format progressidan kattasi olinadi', async () => {
      // Tugatish kitob bo'yicha bir marta — audioda tugatgan odam
      // e-kitob sessiyasida "noldan boshladim" deya olmaydi.
      sessions.findOne.mockResolvedValue(null);
      progress.find.mockResolvedValue([{ percent: 12 }, { percent: 97 }]);

      await service.create('user-1', createDto);

      expect(sessions.create).toHaveBeenCalledWith(expect.objectContaining({ startPercent: 97 }));
    });

    it("progress yo'q bo'lsa mijoz qiymati olinadi", async () => {
      sessions.findOne.mockResolvedValue(null);
      progress.find.mockResolvedValue([]);

      await service.create('user-1', {
        ...(createDto as object),
        startPosition: { percent: 42 },
      } as never);

      expect(sessions.create).toHaveBeenCalledWith(expect.objectContaining({ startPercent: 42 }));
    });

    it('akkaunt yaratilishidan oldingi startedAt rad etiladi', async () => {
      users.findOne.mockResolvedValue({ id: 'user-1', createdAt: new Date(T0 + 60_000) });

      await expect(service.create('user-1', createDto)).rejects.toThrow(BadRequestException);
    });

    it('format kirish tekshiruviga uzatiladi — obuna formatni qamramasa rad etiladi', async () => {
      sessions.findOne.mockResolvedValue(null);

      await service.create('user-1', {
        ...(createDto as object),
        format: BookFormat.AUDIO,
      } as never);

      expect(access.resolveAccess).toHaveBeenCalledWith(
        'user-1',
        { id: 'book-1' },
        BookFormat.AUDIO,
      );
    });
  });

  describe('heartbeat', () => {
    it('odatiy oraliqni qabul qiladi va sessiyani yangilaydi', async () => {
      sessions.findOne.mockResolvedValue(makeSession());

      const result = await service.heartbeat('user-1', 'sess-1', heartbeat());

      expect(result.acceptedSeconds).toBe(60);
      expect(result.session.pages).toBe(3);
      expect(manager.insert).toHaveBeenCalled();
    });

    it("takroriy seq hisoblanmaydi, lekin xato ham emas — ilova yig'indini oladi", async () => {
      sessions.findOne.mockResolvedValue(makeSession({ lastSeq: 5, acceptedSeconds: 300 }));

      const result = await service.heartbeat('user-1', 'sess-1', heartbeat({ seq: 5 }));

      expect(result.acceptedSeconds).toBe(0);
      expect(result.session.minutes).toBe(5);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('tez-tez kelgan heartbeat oraliqni tashlab yubormaydi', async () => {
      // Ilgari 20 soniyalik rate limit oraliqni butunlay rad etardi:
      // V2ReaderEnd oldidan yuborilgan navbatdan tashqari
      // heartbeat'dagi oxirgi soniyalar har sessiyada yo'qolardi.
      sessions.findOne.mockResolvedValue(
        makeSession({ lastSeq: 1, lastHeartbeatAt: new Date(T0 + 55_000) }),
      );

      const result = await service.heartbeat('user-1', 'sess-1', heartbeat({ seq: 2 }));

      expect(result.acceptedSeconds).toBe(60);
      expect(dataSource.transaction).toHaveBeenCalled();
    });

    it('takroriy seq kelganda ham sessiya tirik deb belgilanadi', async () => {
      // Aks holda oflayn navbat takrorlarini yuborib turgan paytda
      // idle skaneri faol sessiyani yopib qo'yardi.
      sessions.findOne.mockResolvedValue(makeSession({ lastSeq: 5 }));

      await service.heartbeat('user-1', 'sess-1', heartbeat({ seq: 5 }));

      expect(sessions.update).toHaveBeenCalledWith(
        { id: 'sess-1' },
        { lastHeartbeatAt: expect.any(Date) },
      );
    });

    it('foydalanuvchi bo‘yicha qulf hisoblashdan oldin olinadi', async () => {
      sessions.findOne.mockResolvedValue(makeSession());

      await service.heartbeat('user-1', 'sess-1', heartbeat());

      expect(manager.query.mock.calls[0][0]).toContain('pg_advisory_xact_lock');
    });

    it('sessiya hisobchilari SQL tomonida oshiriladi — parallel so‘rovda yo‘qolmaydi', async () => {
      sessions.findOne.mockResolvedValue(makeSession({ acceptedSeconds: 300 }));

      await service.heartbeat('user-1', 'sess-1', heartbeat());

      const update = manager.query.mock.calls.find((call: any[]) =>
        call[0].includes('UPDATE activity_sessions'),
      );
      expect(update[0]).toContain('accepted_seconds = accepted_seconds + $4::int');
      expect(update[0]).toContain('last_seq = GREATEST(last_seq, $2::int)');
    });

    it('server vaqtidan 24 soatdan orqadagi oraliq rad etiladi', async () => {
      // Mijoz bergan `startedAt` ga bog'lash yolg'izligida yetarli
      // emas: har o'tgan kun uchun bitta sessiya ochib 30 kunlik
      // "tarix" va haqiqiy seriya yasash mumkin bo'lardi.
      const twoDaysAgo = T0 - 2 * 24 * 60 * 60 * 1000;
      sessions.findOne.mockResolvedValue(makeSession({ startedAt: new Date(twoDaysAgo) }));
      const past = {
        from: new Date(twoDaysAgo).toISOString(),
        to: new Date(twoDaysAgo + 60_000).toISOString(),
      };

      await expect(
        service.heartbeat(
          'user-1',
          'sess-1',
          heartbeat({ interval: past, sentAt: new Date(twoDaysAgo + 60_000).toISOString() }),
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('sessiya oralig‘idan oldingi vaqt qabul qilinmaydi', async () => {
      // Yangi sessiya bilan bir oylik tarixni to'ldirishga yo'l yo'q.
      sessions.findOne.mockResolvedValue(makeSession({ startedAt: new Date(T0) }));
      const old = {
        from: new Date(T0 - 10 * 24 * 60 * 60 * 1000).toISOString(),
        to: new Date(T0 - 10 * 24 * 60 * 60 * 1000 + 60_000).toISOString(),
      };

      await expect(
        service.heartbeat('user-1', 'sess-1', heartbeat({ interval: old })),
      ).rejects.toThrow(BadRequestException);
    });

    it('kirish huquqi yo‘qolsa sessiya yopiladi va rad etiladi', async () => {
      sessions.findOne.mockResolvedValue(
        makeSession({ accessCheckedAt: new Date(T0 - 60 * 60 * 1000) }),
      );
      access.resolveAccess.mockResolvedValue({ allowed: false });

      await expect(service.heartbeat('user-1', 'sess-1', heartbeat())).rejects.toThrow(
        ForbiddenException,
      );
      expect(sessions.update).toHaveBeenCalledWith(
        { id: 'sess-1', endedAt: IsNull() },
        expect.objectContaining({ closedBy: SessionClosedBy.ACCESS_LOST }),
      );
    });

    it('kirish yaqinda tekshirilgan bo‘lsa qayta tekshirilmaydi', async () => {
      sessions.findOne.mockResolvedValue(makeSession({ accessCheckedAt: new Date(T0 + 59_000) }));

      await service.heartbeat('user-1', 'sess-1', heartbeat());

      expect(access.resolveAccess).not.toHaveBeenCalled();
    });

    it('yopilgan sessiyaga heartbeat 409 beradi', async () => {
      sessions.findOne.mockResolvedValue(makeSession({ endedAt: new Date(T0 + 60_000) }));

      await expect(service.heartbeat('user-1', 'sess-1', heartbeat())).rejects.toThrow(
        ConflictException,
      );
    });

    it('kelajakdagi vaqt rad etiladi', async () => {
      sessions.findOne.mockResolvedValue(makeSession());
      const future = new Date(T0 + 60_000 + 10 * 60_000).toISOString();

      await expect(
        service.heartbeat('user-1', 'sess-1', heartbeat({ sentAt: future })),
      ).rejects.toThrow(BadRequestException);
    });

    it('teskari oraliq rad etiladi', async () => {
      sessions.findOne.mockResolvedValue(makeSession());
      const reversed = {
        from: new Date(T0 + 60_000).toISOString(),
        to: new Date(T0).toISOString(),
      };

      await expect(
        service.heartbeat('user-1', 'sess-1', heartbeat({ interval: reversed })),
      ).rejects.toThrow(BadRequestException);
    });

    it("qoplangan oraliqda ham seriya bazadan o'qiladi", async () => {
      // Dvigatel chaqirilmaydi, lekin javobdagi seriya nol bo'lib
      // qolmasligi kerak — ilova V2ReaderEnd oynasini shundan
      // to'ldiradi.
      sessions.findOne.mockResolvedValue(makeSession());
      manager.createQueryBuilder.mockReturnValue(
        coveredQuery([{ fromAt: new Date(T0), toAt: new Date(T0 + 60_000) }]),
      );
      dataSource.getRepository.mockReturnValue({
        findOne: jest.fn().mockResolvedValue({ streakCurrent: 7 }),
      });

      const result = await service.heartbeat('user-1', 'sess-1', heartbeat());

      expect(result.acceptedSeconds).toBe(0);
      expect(result.streak.current).toBe(7);
    });

    it('allaqachon hisoblangan oraliq ikkinchi marta sanalmaydi', async () => {
      sessions.findOne.mockResolvedValue(makeSession());
      manager.createQueryBuilder.mockReturnValue(
        coveredQuery([{ fromAt: new Date(T0), toAt: new Date(T0 + 60_000) }]),
      );

      const result = await service.heartbeat('user-1', 'sess-1', heartbeat());

      expect(result.acceptedSeconds).toBe(0);
    });

    it('audio sessiyada ebook signali e’tiborga olinmaydi', async () => {
      sessions.findOne.mockResolvedValue(makeSession({ format: BookFormat.AUDIO }));

      const result = await service.heartbeat(
        'user-1',
        'sess-1',
        heartbeat({ ebook: null, audio: { playingSeconds: 45, playbackRate: 1 } }),
      );

      expect(result.acceptedSeconds).toBe(45);
    });
  });

  describe('end', () => {
    // Sessiya 18 daqiqa davom etdi — soat shuncha oldinga suriladi,
    // aks holda `endedAt` "kelajakda" deb rad etilardi.
    beforeEach(() => jest.setSystemTime(new Date(T0 + 1080_000)));

    it('sessiyani yopadi va CLIENT deb belgilaydi', async () => {
      sessions.findOne.mockResolvedValue(makeSession({ acceptedSeconds: 1080, pagesValid: 9 }));

      const result = await service.end('user-1', 'sess-1', {
        endedAt: new Date(T0 + 1080_000).toISOString(),
      } as never);

      expect(result.summary.minutes).toBe(18);
      expect(result.summary.pages).toBe(9);
      // `endedAt: IsNull()` shart: oddiy `null` SQL'da `= NULL`
      // bo'lib, yangilanish hech bir qatorga tegmasdi.
      expect(sessions.update).toHaveBeenCalledWith(
        { id: 'sess-1', endedAt: IsNull() },
        expect.objectContaining({ closedBy: SessionClosedBy.CLIENT }),
      );
    });

    it("end oxirgi pozitsiya bo'yicha kitob tugatishni baholaydi", async () => {
      // Oxirgi heartbeat 93% da bo'lib, foydalanuvchi qolganini
      // bir daqiqada o'qib reader'ni yopsa, mukofot faqat shu
      // yerda yetib keladi.
      sessions.findOne.mockResolvedValue(makeSession({ endPercent: 99 }));

      await service.end('user-1', 'sess-1', {
        endedAt: new Date(T0 + 1080_000).toISOString(),
        endPosition: { percent: 99 },
      } as never);

      expect(rulesEngine.awardBookFinished).toHaveBeenCalledWith(
        manager,
        expect.objectContaining({ bookId: 'book-1', currentPercent: 99 }),
      );
    });

    it("pozitsiya yo'q bo'lsa kitob tugatish baholanmaydi", async () => {
      sessions.findOne.mockResolvedValue(makeSession({ endPercent: null }));

      await service.end('user-1', 'sess-1', {
        endedAt: new Date(T0 + 1080_000).toISOString(),
      } as never);

      expect(rulesEngine.awardBookFinished).not.toHaveBeenCalled();
    });

    it('kech kelgan takroriy end sessiyani qayta yozmaydi', async () => {
      sessions.findOne.mockResolvedValue(
        makeSession({ endedAt: new Date(T0 + 600_000), acceptedSeconds: 600 }),
      );

      await service.end('user-1', 'sess-1', {
        endedAt: new Date(T0 + 1080_000).toISOString(),
      } as never);

      expect(sessions.update).not.toHaveBeenCalled();
    });
  });

  describe('closeIdleSessions', () => {
    it('timeout bilan yopilgan sessiyada bob tugatish tekshiriladi', async () => {
      // Ilova `end` ni ishonchli yubora olmaydi — tugatgan bobi
      // uchun hech narsa olmay qolmasin (§4.2).
      sessions.find.mockResolvedValue([
        {
          id: 'sess-1',
          userId: 'user-1',
          editionId: 'edition-1',
          format: BookFormat.EBOOK,
          startedAt: new Date(T0),
          lastHeartbeatAt: new Date(T0 + 30_000),
        },
      ]);
      manager.query.mockResolvedValue([{ chapter_index: 2 }]);

      await service.closeIdleSessions();

      expect(rulesEngine.awardChapters).toHaveBeenCalledWith(
        manager,
        expect.objectContaining({ sessionId: 'sess-1', candidates: [2] }),
      );
    });

    it("nashri yo'q sessiyada bob tekshiruvi o'tkazib yuboriladi", async () => {
      sessions.find.mockResolvedValue([
        {
          id: 'sess-2',
          userId: 'user-1',
          editionId: null,
          format: BookFormat.EBOOK,
          startedAt: new Date(T0),
          lastHeartbeatAt: null,
        },
      ]);

      await service.closeIdleSessions();

      expect(rulesEngine.awardChapters).not.toHaveBeenCalled();
    });

    it("oxirgi heartbeat vaqtini endedAt qilib qo'yadi", async () => {
      const lastHeartbeatAt = new Date(T0 + 30_000);
      sessions.find.mockResolvedValue([{ id: 'sess-1', startedAt: new Date(T0), lastHeartbeatAt }]);

      const closed = await service.closeIdleSessions();

      expect(closed).toBe(1);
      expect(sessions.update).toHaveBeenCalledWith(
        { id: 'sess-1', endedAt: IsNull() },
        { endedAt: lastHeartbeatAt, closedBy: SessionClosedBy.TIMEOUT },
      );
    });

    it('heartbeat kelmagan sessiya startedAt bilan yopiladi', async () => {
      sessions.find.mockResolvedValue([
        { id: 'sess-2', startedAt: new Date(T0), lastHeartbeatAt: null },
      ]);

      await service.closeIdleSessions();

      expect(sessions.update).toHaveBeenCalledWith(
        { id: 'sess-2', endedAt: IsNull() },
        { endedAt: new Date(T0), closedBy: SessionClosedBy.TIMEOUT },
      );
    });
  });
});
