import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { WrappedReport } from './wrapped-report.entity';
import { PercentileScale, buildPercentileScale, topPercentFromScale } from './wrapped-percentile';
import { dayKeyStart } from '@modules/gamification/day-key';
import { WrappedRules, isWindowOpen } from './wrapped-settings';
import { GamificationSettingsService } from '@modules/gamification/gamification-settings.service';
import { SocialSettingsService } from './social-settings.service';

/**
 * Keshlanadigan **faktlar**.
 *
 * Kitob nomi va turkum nomi bu yerda saqlanmaydi: ular javob
 * paytida olinadi. Aks holda keyin nashrdan olingan kitobning
 * nomi keshda muzlab qolar va yakun kartasi (u ulashish uchun
 * mo'ljallangan) uni tashqariga chiqarib yuborardi.
 */
export interface WrappedPayload {
  topPercent: number | null;
  booksFinished: number;
  pages: number;
  hours: number;
  /**
   * `minutes` — **soat yetmaydigan** kitob uchun: "0 soat · 4 kun"
   * o'rniga "45 daqiqa · 4 kun" (mobil hisobot, 2026-11-09).
   * Eski keshlarda yo'q, shuning uchun ixtiyoriy.
   */
  longestBook: { bookId: string; hours: number; minutes?: number; days: number } | null;
  favoriteCategoryId: string | null;
  longestStreak: number;
}

export interface LongestBookView {
  bookId: string;
  title: LocalizedText;
  coverUrl: string | null;
  hours: number;
  minutes: number;
  days: number;
}

export interface WrappedView {
  year: number;
  available: boolean;
  availableFrom?: string;
  /**
   * `available: false` bo'lganda oyna **yopilgan** sanani ham
   * beradi: `availableFrom` o'tib ketgan bo'lsa ilova "20-dekabrdan
   * ochiladi" deb yozib turardi (mobil hisobot, 2026-11-09).
   */
  availableUntil?: string;
  /** Nega ko'rinmayapti: oyna yopiq yoki faollik yetmagan. */
  reason?: 'WINDOW' | 'ACTIVITY';
  cards?: string[];
  topPercent?: number | null;
  booksFinished?: number;
  pages?: number;
  hours?: number;
  longestBook?: LongestBookView | null;
  favoriteCategory?: { id: string; name: LocalizedText } | null;
  longestStreak?: number;
}

/** Bitta so'rovda oldindan hisoblanadigan foydalanuvchilar. */
const PRECOMPUTE_BATCH = 500;

/** Bir yurishdagi eng ko'p partiya — ish cheksiz cho'zilmasin. */
const PRECOMPUTE_MAX_ROUNDS = 20;

/**
 * Yil tugamagan bo'lsa kesh qancha yashaydi (ms).
 *
 * Oyna 20-dekabrda, ya'ni **yil tugashidan oldin** ochiladi
 * (§3): o'sha paytdagi raqamlar hali to'liq emas. Yil
 * tugagandan keyin hisoblangan yozuv esa yakuniy va
 * muddatsiz.
 */
const PARTIAL_TTL_MS = 6 * 60 * 60 * 1000;

/**
 * Yil yakuni (BACKEND_API.md §3.16).
 *
 * **Har doim `200`** qaytaradi: ilova kirish nuqtasini doim
 * ko'rsatadi va `available` ni javobdan o'qiydi. Oyna yopiq
 * bo'lsa yoki yillik faollik yetmasa — faqat `availableFrom`.
 *
 * Statistika keshlanadi: butun yilni qayta yig'ish qimmat, yil
 * esa tugagandan keyin o'zgarmaydi.
 */
@Injectable()
export class WrappedService {
  private readonly logger = new Logger(WrappedService.name);

  constructor(
    @InjectRepository(WrappedReport)
    private readonly reports: Repository<WrappedReport>,
    private readonly settings: SocialSettingsService,
    // `yearlyChallenge.startDate` — eski o'qishlar chegarasi (A2).
    private readonly gamification: GamificationSettingsService,
  ) {}

  async view(userId: string, requestedYear?: number, now: Date = new Date()): Promise<WrappedView> {
    const rules = await this.settings.getWrapped();
    const year = requestedYear ?? rules.year;

    // Oyna faqat sozlamadagi yil uchun ochiq: o'tgan yillarning
    // yakunini ko'rsatish alohida qaror, hozir shartnomada yo'q.
    //
    // Sanalar **berilmaydi**: ular sozlamadagi yilga tegishli, ya'ni
    // `?year=2025` so'roviga 2026 ning oynasi qaytar va ilova "2025
    // yakuni 20-dekabrdan ochiladi" deb yozardi.
    if (year !== rules.year) {
      return { year, available: false, reason: 'WINDOW' };
    }

    if (!isWindowOpen(rules, now)) {
      return {
        year,
        available: false,
        availableFrom: rules.availableFrom,
        availableUntil: rules.availableUntil,
        reason: 'WINDOW',
      };
    }

    const report = await this.report(userId, year, now);
    if (report.minutes < rules.minActivityMinutes) {
      // `reason` — ilova to'g'ri xabarni ko'rsatishi uchun:
      // o'tib ketgan `availableFrom` sanasi bilan "20-dekabrda
      // ochiladi" deb yozib turardi.
      return {
        year,
        available: false,
        availableFrom: rules.availableFrom,
        availableUntil: rules.availableUntil,
        reason: 'ACTIVITY',
      };
    }

    const facts = report.payload as unknown as WrappedPayload;
    const longestBook = await this.bookView(facts.longestBook);
    const favoriteCategory = await this.categoryView(facts.favoriteCategoryId);

    const view = {
      year,
      available: true,
      booksFinished: facts.booksFinished,
      pages: facts.pages,
      hours: facts.hours,
      longestStreak: facts.longestStreak,
      // Ko'rsatiladigan maydonlar **hozirgi** katalogdan: nashrdan
      // olingan kitob yoki o'chirilgan turkum javobga tushmaydi.
      longestBook,
      favoriteCategory,
      topPercent: facts.topPercent,
    };

    // Ma'lumoti yo'q karta **javobga tushmaydi** (mahsulot egasi
    // qarori, 2026-11-05). Ilova kelmagan kartani ko'rsatmaydi,
    // ya'ni "eng sevimli muallif" bo'sh holda chiqmaydi. 2026 —
    // qisqa yil: ko'p foydalanuvchida bir nechta karta uchun
    // ma'lumot yetmaydi.
    return { ...view, cards: rules.cards.filter((card) => hasCardData(card, view, rules)) };
  }

  /**
   * Launchgacha (v1 da) tugatilgan kitoblar soni.
   *
   * Ledgerda sanalgani ikki marta hisoblanmaydi. `startDate`
   * belgilanmagan bo'lsa 0: chegara yo'q paytda forjlangan
   * yozuvni haqiqiydan ajratib bo'lmaydi.
   */
  private async legacyFinished(userId: string, from: string, to: string): Promise<number> {
    const launchDay = (await this.gamification.getYearlyChallenge()).startDate;
    if (!launchDay) return 0;

    const [row] = await this.reports.query(
      `SELECT COUNT(*)::int AS total
         FROM (
           SELECT DISTINCT p."bookId"
             FROM reading_progress p
            WHERE p."userId" = $1::uuid
              AND p.deleted_at IS NULL
              AND p."finishedAt" IS NOT NULL
              -- Kun chegarasi **Toshkent 03:00** bo'yicha, ledger
              -- day_key kabi (ClaimFinishedBooks shu ifodani
              -- ishlatadi). UTC yarim kechasi bilan solishtirilsa,
              -- 31-dekabr 23:00 UTC da tugatilgan kitob ledgerda
              -- keyingi yilga, bu yerda esa o'tgan yilga tushib,
              -- finishedBooks ning ikki yarmi ajralib ketardi.
              AND (((p."finishedAt" AT TIME ZONE 'UTC') + interval '2 hours')::date) >= $2::date
              AND (((p."finishedAt" AT TIME ZONE 'UTC') + interval '2 hours')::date) <= $3::date
              AND (((p."finishedAt" AT TIME ZONE 'UTC') + interval '2 hours')::date) < $4::date
              AND NOT EXISTS (
                    SELECT 1 FROM acorn_ledger l
                     WHERE l.user_id = p."userId"
                       AND l.code = 'BOOK_FINISHED'
                       AND l.idempotency_key = 'BOOK:' || p."userId"::text || ':' || p."bookId"::text
                  )
         ) t`,
      [userId, from, to, launchDay],
    );
    return Number(row?.total ?? 0);
  }

  /** Kitobning joriy katalogdagi ko'rinishi; shartga mos kelmasa `null`. */
  private async bookView(fact: WrappedPayload['longestBook']): Promise<LongestBookView | null> {
    if (!fact) return null;

    const [row] = await this.reports.query(
      `SELECT title, "coverUrl" AS cover_url
         FROM books
        WHERE id = $1::uuid AND deleted_at IS NULL AND status = 'PUBLISHED'`,
      [fact.bookId],
    );
    if (!row) return null;

    return {
      bookId: fact.bookId,
      title: row.title,
      coverUrl: row.cover_url ?? null,
      hours: fact.hours,
      // Odatda `hasBookMinutes` bunday payloadni keshdan
      // o'tkazmaydi; bu — maydon doim bo'lishini kafolatlaydigan
      // oxirgi to'siq (ilova `null` tekshirmasin).
      minutes: fact.minutes ?? fact.hours * 60,
      days: fact.days,
    };
  }

  private async categoryView(
    categoryId: string | null,
  ): Promise<{ id: string; name: LocalizedText } | null> {
    if (!categoryId) return null;

    const [row] = await this.reports.query(
      `SELECT c.id, c.name
         FROM categories c
        WHERE c.id = $1::uuid
          AND c.deleted_at IS NULL
          -- Turkumning o'zi mavjudligi yetmaydi: u faqat
          -- nashrdan olingan kitoblardan yig'ilgan bo'lishi
          -- mumkin. Unda yakunda "sevimli turkum" ko'rinar,
          -- lekin foydalanuvchi uning ortidagi hech narsani
          -- ochа olmasdi — eng uzun kitob bilan bir xil qoida.
          AND EXISTS (
            SELECT 1
              FROM book_categories bc
              JOIN books b ON b.id = bc."booksId"
             WHERE bc."categoriesId" = c.id
               AND b.deleted_at IS NULL
               AND b.status = 'PUBLISHED'
          )`,
      [categoryId],
    );
    return row ? { id: row.id, name: row.name } : null;
  }

  /**
   * Keshdan oladi yoki hisoblab saqlaydi.
   *
   * **Eskirgan kesh qayta hisoblanadi.** Yil tugashidan oldin
   * hisoblangan yozuv to'liq emas: yanvarda faol bo'lgan
   * foydalanuvchi uchun hisoblangan "2026 yakuni" dekabrda ham
   * yanvardagi raqamlarni ko'rsatib turardi.
   */
  private async report(userId: string, year: number, now: Date): Promise<WrappedReport> {
    const cached = await this.reports.findOne({ where: { userId, year } });
    if (cached && isFresh(cached, year, now) && hasBookMinutes(cached)) return cached;

    return this.compute(userId, year);
  }

  /**
   * Yillik statistikani hisoblaydi va keshga yozadi.
   *
   * Manbalar **server tasdiqlaydigan** joylardan: kunlik
   * yig'indi (`daily_activity`) va sessiyalar. `reading_progress`
   * ishlatilmaydi — uni mijoz to'ldiradi (nishonlardagi kabi).
   */
  async compute(userId: string, year: number, scale?: PercentileScale): Promise<WrappedReport> {
    const from = `${year}-01-01`;
    const to = `${year}-12-31`;

    const [totals] = await this.reports.query(
      `SELECT COALESCE(SUM(valid_minutes), 0)::int AS minutes,
              COALESCE(SUM(pages), 0)::int AS pages,
              COALESCE(SUM(reading_seconds + listening_seconds), 0)::bigint AS seconds
         FROM daily_activity
        WHERE user_id = $1::uuid AND day_key BETWEEN $2 AND $3`,
      [userId, from, to],
    );

    // Loyihadagi yagona naqsh (`badge-progress.service.ts`):
    // kalitdan kitob id'si olinadi va anti-cheat **bekor
    // qilgan** yozuvlar chiqariladi — aks holda qaytarilgan
    // "kitob tugatildi" yakunda baribir sanalardi.
    const [books] = await this.reports.query(
      `SELECT COUNT(DISTINCT split_part(l.idempotency_key, ':', 3))::int AS finished
         FROM acorn_ledger l
        WHERE l.user_id = $1::uuid
          AND l.code = 'BOOK_FINISHED'
          AND l.day_key BETWEEN $2::date AND $3::date
          AND NOT EXISTS (
            SELECT 1 FROM acorn_ledger r
             WHERE r.reverses_id = l.id
               AND r.user_id = l.user_id
               AND r.code = 'SESSION_REVERSAL')`,
      [userId, from, to],
    );

    // Eski ilovada (v1) tugatilgan kitoblar ham sanaladi — marafon
    // kartasi bilan bir xil qoida (A2 qarori, 2026-11-05). Aks
    // holda "Yil yakuni" 1 kitob deb yozar, marafon kartasi esa
    // 4 ni ko'rsatardi.
    //
    // Chegara — `yearlyChallenge.startDate`: keyingisi
    // `PUT /books/:id/progress` bilan forjlanishi mumkin.
    const legacyBooks = await this.legacyFinished(userId, from, to);

    const minutes = totals?.minutes ?? 0;
    const payload: WrappedPayload = {
      // Persentil **hisoblash paytida** aniqlanadi va keshga
      // tushadi: har so'rovda qayta hisoblansa, bir xil
      // muzlatilgan statistika uchun raqam har safar
      // o'zgarib turardi.
      topPercent: await this.topPercent(from, to, minutes, scale),
      booksFinished: (books?.finished ?? 0) + legacyBooks,
      pages: totals?.pages ?? 0,
      hours: Math.round(Number(totals?.seconds ?? 0) / 3600),
      longestBook: await this.longestBook(userId, year),
      favoriteCategoryId: await this.favoriteCategory(userId, year),
      longestStreak: await this.longestStreak(userId, from, to),
    };

    await this.reports.query(
      `INSERT INTO wrapped_reports (user_id, year, payload, minutes)
       VALUES ($1::uuid, $2::int, $3::jsonb, $4::int)
       ON CONFLICT (user_id, year)
       DO UPDATE SET payload = EXCLUDED.payload, minutes = EXCLUDED.minutes,
                     computed_at = now()`,
      [userId, year, JSON.stringify(payload), minutes],
    );

    return { userId, year, payload: payload as never, minutes, computedAt: new Date() };
  }

  /**
   * Eng ko'p vaqt sarflangan kitob.
   *
   * Kunlar soni **alohida** sanaladi: "14 soat · 9 kun" —
   * sessiyalar soni emas, kitob bilan o'tkazilgan kunlar.
   */
  private async longestBook(userId: string, year: number): Promise<WrappedPayload['longestBook']> {
    const [row] = await this.reports.query(
      `SELECT s.book_id,
              SUM(s.accepted_seconds)::bigint AS seconds,
              -- Kunlar **kun kaliti chegarasi** bilan (03:00
              -- Toshkent = UTC +02:00): aks holda kechqurun
              -- 23:00 da boshlangan sessiya ikkita kun bo'lib
              -- sanalar va "14 soat · 9 kun" kartasi
              -- sarlavhadagi soatlarga qarshi chiqardi.
              count(DISTINCT date(s.started_at + interval '2 hours'))::int AS days
         FROM activity_sessions s
         JOIN books b ON b.id = s.book_id AND b.deleted_at IS NULL AND b.status = 'PUBLISHED'
        WHERE s.user_id = $1::uuid
          AND s.started_at >= $2::timestamptz AND s.started_at < $3::timestamptz
          AND s.accepted_seconds > 0
        GROUP BY s.book_id
        ORDER BY seconds DESC
        LIMIT 1`,
      [userId, yearStart(year), yearStart(year + 1)],
    );
    if (!row) return null;

    return {
      bookId: row.book_id,
      // **Pastga** yaxlitlanadi, `Math.round` emas: `minutes` bilan
      // birga kelgani uchun ikkisi qarama-qarshi bo'lmasligi kerak.
      // Yaxlitlashda 45 daqiqa `hours: 1` bo'lar va "1 soat" deb
      // chizilardi, `minutes` esa 45 ni ko'rsatardi. Floor bilan
      // shartnoma aniq: `hours === 0` ⇔ bir soatdan kam.
      hours: Math.floor(Number(row.seconds) / 3600),
      minutes: Math.round(Number(row.seconds) / 60),
      days: row.days,
    };
  }

  /** Eng ko'p vaqt sarflangan turkum. */
  private async favoriteCategory(userId: string, year: number): Promise<string | null> {
    // Katalog qoidasi bu yerda ham: nashrdan olingan kitobning
    // turkumi sevimli turkumga aylanib qolmasligi kerak
    // (`categories.service.ts` dagi join bilan bir xil).
    const [row] = await this.reports.query(
      `SELECT c.id, SUM(s.accepted_seconds)::bigint AS seconds
         FROM activity_sessions s
         JOIN books b ON b.id = s.book_id AND b.deleted_at IS NULL AND b.status = 'PUBLISHED'
         JOIN book_categories bc ON bc."booksId" = b.id
         JOIN categories c ON c.id = bc."categoriesId" AND c.deleted_at IS NULL
        WHERE s.user_id = $1::uuid
          AND s.started_at >= $2::timestamptz AND s.started_at < $3::timestamptz
          AND s.accepted_seconds > 0
        GROUP BY c.id
        ORDER BY seconds DESC
        LIMIT 1`,
      [userId, yearStart(year), yearStart(year + 1)],
    );
    return row?.id ?? null;
  }

  /**
   * Yildagi eng uzun seriya.
   *
   * Ketma-ket kunlar **bazada** sanaladi: butun yilni dasturga
   * tortib, u yerda sanash 365 qatorni ko'chirish demakdir, bu
   * esa oldindan hisoblash yurishida minglab foydalanuvchiga
   * ko'payadi.
   */
  private async longestStreak(userId: string, from: string, to: string): Promise<number> {
    const [row] = await this.reports.query(
      `WITH days AS (
         SELECT day_key::date AS d,
                row_number() OVER (ORDER BY day_key) AS seq
           FROM daily_activity
          WHERE user_id = $1::uuid AND day_key BETWEEN $2 AND $3
            AND (goal_met OR frozen)
       )
       SELECT COALESCE(MAX(len), 0)::int AS longest
         FROM (SELECT count(*) AS len FROM days GROUP BY d - (seq || ' days')::interval) runs`,
      [userId, from, to],
    );
    return row?.longest ?? 0;
  }

  /**
   * Yil bo'yicha faol foydalanuvchilarning daqiqalari — persentil
   * maxraji. Partiyali yurish birinchi partiyadan **keyin** bir
   * marta chaqiradi.
   *
   * Tartiblash SQL tomonida: xotirada qayta tartiblash kerak emas.
   *
   * `public` — e2e test ikki yo'lni (SQL va shkala) solishtirish
   * uchun ishlatadi. Faqat o'qiydi.
   */
  async loadPercentileScale(from: string, to: string): Promise<PercentileScale> {
    const rows: { minutes: string }[] = await this.reports.query(
      `SELECT SUM(valid_minutes)::bigint AS minutes
         FROM daily_activity
        WHERE day_key BETWEEN $1 AND $2
        GROUP BY user_id
       HAVING SUM(valid_minutes) > 0
        ORDER BY 1 DESC`,
      [from, to],
    );
    return buildPercentileScale(rows.map((row) => Number(row.minutes)));
  }

  /**
   * Shkalani yuklaydi, yiqilsa — `undefined`.
   *
   * Ilgari maxraj har foydalanuvchi uchun alohida so'ralardi, ya'ni
   * bitta so'rovning yiqilishi bitta foydalanuvchini o'tkazib
   * yuborardi. Shkala umumiy bo'lgani uchun uning yiqilishi butun
   * yurishni `FAILED` qilardi — shuning uchun xatoda eski (sekinroq)
   * SQL yo'liga qaytamiz.
   */
  private async tryLoadPercentileScale(
    from: string,
    to: string,
  ): Promise<PercentileScale | undefined> {
    try {
      return await this.loadPercentileScale(from, to);
    } catch (error) {
      this.logger.error('Persentil shkalasi yuklanmadi — SQL yo‘liga qaytildi', error as Error);
      return undefined;
    }
  }

  /**
   * Foydalanuvchi eng faol necha foiz ichida.
   *
   * Faqat shu yilda faollik ko'rsatganlar orasida: butun
   * bazaga nisbatan hisoblansa, har kim "eng faol 1%" bo'lib
   * chiqardi.
   */
  private async topPercent(
    from: string,
    to: string,
    minutes: number,
    scale?: PercentileScale,
  ): Promise<number | null> {
    if (minutes <= 0) return null;
    // Partiyali yurishda shkala bir marta yuklangan — bazaga
    // qaytmaymiz (ilgari har foydalanuvchi uchun butun yilni
    // qaytadan agregatsiya qilardi).
    if (scale) return topPercentFromScale(scale, minutes);

    // Maxraj **faollik manbasidan**, kesh jadvalidan emas:
    // `wrapped_reports` ga birinchi tushgan odam "eng faol
    // 100%" bo'lib chiqar va raqam jadval to'lgani sari
    // pasayib turardi.
    const [row] = await this.reports.query(
      `WITH totals AS (
         SELECT user_id, SUM(valid_minutes) AS minutes
           FROM daily_activity
          WHERE day_key BETWEEN $1 AND $2
          GROUP BY user_id
         HAVING SUM(valid_minutes) > 0
       )
       SELECT count(*)::int AS total,
              count(*) FILTER (WHERE minutes > $3)::int AS above
         FROM totals`,
      [from, to, minutes],
    );
    if (!row?.total) return null;

    // Kamida 1%: "eng faol 0%" ma'nosiz.
    return Math.max(1, Math.ceil(((row.above + 1) / row.total) * 100));
  }

  /**
   * Adminning qayta hisoblashi (§11.2).
   *
   * Kechki `precompute` dan ikki farqi bor: oyna yopiq bo'lsa
   * ham ishlaydi (admin ataylab so'ragan) va **mavjud**
   * hisobotlarni ham yangilaydi — "qayta hisoblash" aynan shu
   * degani, aks holda eski keshlar joyida qolardi.
   *
   * `onBatch` — har partiyadan keyingi "tirikman" signali
   * (holat jadvalini yangilash uchun).
   */
  async recompute(year: number, onBatch?: () => Promise<void>): Promise<number> {
    let total = 0;
    let after = 0;
    const scale = await this.tryLoadPercentileScale(`${year}-01-01`, `${year}-12-31`);

    for (;;) {
      const rows: { user_id: string }[] = await this.reports.query(
        `SELECT DISTINCT user_id
           FROM daily_activity
          WHERE day_key BETWEEN $1 AND $2
          ORDER BY user_id
          LIMIT $3 OFFSET $4`,
        [`${year}-01-01`, `${year}-12-31`, PRECOMPUTE_BATCH, after],
      );
      if (!rows.length) break;

      for (const row of rows) {
        try {
          await this.compute(row.user_id, year, scale);
          total += 1;
        } catch (error) {
          this.logger.error(`Yil yakuni hisoblanmadi: ${row.user_id}`, error as Error);
        }
      }
      after += rows.length;
      // Har partiyadan keyin "tirikman" signali: holat shu
      // bo'yicha eskirgan deb belgilanadi, ish boshlangan
      // vaqt bo'yicha emas — soatlab ketadigan haqiqiy yurish
      // tashlandiq deb hisoblanib qolmasin.
      await onBatch?.();
      if (rows.length < PRECOMPUTE_BATCH) break;
    }

    this.logger.log(`Yil yakuni qayta hisoblandi (${year}): ${total} ta foydalanuvchi.`);
    return total;
  }

  /** `minActivityMinutes` dan o'tganlar soni (§11.1). */
  async eligibleCount(year: number, minMinutes: number): Promise<number> {
    const [row] = await this.reports.query(
      `SELECT COUNT(*)::int AS total
         FROM (
           SELECT user_id
             FROM daily_activity
            WHERE day_key BETWEEN $1 AND $2
            GROUP BY user_id
           HAVING SUM(valid_minutes) >= $3::int
         ) eligible`,
      [`${year}-01-01`, `${year}-12-31`, minMinutes],
    );
    return Number(row?.total ?? 0);
  }

  /** Shu yil uchun hisoblangan hisobotlar soni. */
  async computedCount(year: number): Promise<number> {
    return this.reports.count({ where: { year } });
  }

  /**
   * Oldindan hisoblash (dekabr oxiri cron).
   *
   * Oyna ochilishidan oldin ishga tushadi: birinchi so'rov
   * butun yilni hisoblab, javobni kutib qoldirmasin.
   */
  async precompute(rules?: WrappedRules): Promise<number> {
    const settings = rules ?? (await this.settings.getWrapped());
    const year = settings.year;

    // Oyna ochilmagan va yil tugamagan bo'lsa hisoblashning
    // ma'nosi yo'q: natija to'liq bo'lmas va kesh sifatida
    // yozilib, yil oxirida eskirgan raqamlarni ko'rsatardi.
    const now = new Date();
    if (!isWindowOpen(settings, now) && now < yearStart(year + 1)) {
      return 0;
    }

    let total = 0;
    // Shkala **birinchi partiya topilgandan keyin** yuklanadi: har
    // kechada ishlaydigan cron hisoblanmagan odam qolmaganda ham
    // butun yillik faollikni agregatsiya qilardi.
    let scale: PercentileScale | undefined;
    for (let round = 0; round < PRECOMPUTE_MAX_ROUNDS; round += 1) {
      const rows: { user_id: string }[] = await this.reports.query(
        `SELECT DISTINCT d.user_id
           FROM daily_activity d
          WHERE d.day_key BETWEEN $1 AND $2
            AND NOT EXISTS (
              SELECT 1 FROM wrapped_reports w
               WHERE w.user_id = d.user_id AND w.year = $3::int)
          LIMIT $4`,
        [`${year}-01-01`, `${year}-12-31`, year, PRECOMPUTE_BATCH],
      );
      if (!rows.length) break;
      scale ??= await this.tryLoadPercentileScale(`${year}-01-01`, `${year}-12-31`);

      for (const row of rows) {
        try {
          await this.compute(row.user_id, year, scale);
          total += 1;
        } catch (error) {
          this.logger.error(`Yil yakuni hisoblanmadi: ${row.user_id}`, error as Error);
        }
      }
      if (rows.length < PRECOMPUTE_BATCH) break;
    }

    if (total > 0) {
      this.logger.log(`Yil yakuni oldindan hisoblandi: ${total} ta foydalanuvchi.`);
    }
    return total;
  }
}

/** Yil boshlanish momenti — kun kaliti chegarasi bilan. */
function yearStart(year: number): Date {
  return dayKeyStart(`${year}-01-01`);
}

/**
 * Keshda `longestBook.minutes` bormi.
 *
 * `minutes` maydonidan **oldin** yozilgan payload'da u yo'q va
 * soatdan keltirib chiqarish aynan kerakli holatni buzadi:
 * yarim soatdan kam o'qilgan kitobda `hours: 0`, demak `minutes`
 * ham 0 bo'lib chiqar va ilova "0 daqiqa" deb yozardi.
 *
 * Bunday yozuv o'zi tuzalmaydi: yil tugagandan keyin hisoblangan
 * kesh `isFresh` bo'yicha **muddatsiz**, `precompute` esa faqat
 * hisobotsiz foydalanuvchini oladi. Shuning uchun eskirgan deb
 * belgilanadi va qayta hisoblanadi.
 */
function hasBookMinutes(report: WrappedReport): boolean {
  const longest = (report.payload as unknown as WrappedPayload | null)?.longestBook;
  return !longest || typeof longest.minutes === 'number';
}

/**
 * Kesh hali yaroqlimi.
 *
 * Yil tugagandan keyin hisoblangan yozuv **yakuniy**. Oyna yil
 * tugashidan oldin ochilgani uchun (20-dekabr), o'sha paytdagi
 * raqamlar to'liq emas va qisqa muddat yashaydi.
 */
function isFresh(report: WrappedReport, year: number, now: Date): boolean {
  const computedAt = new Date(report.computedAt).getTime();
  if (computedAt >= yearStart(year + 1).getTime()) return true;
  return now.getTime() - computedAt < PARTIAL_TTL_MS;
}

/**
 * Karta ko'rsatishga arziydimi.
 *
 * Nol ham ma'lumot emas: "0 kitob" yoki "0 soat" kartasi yakunni
 * bayram qilish o'rniga eslatib turardi. Noma'lum karta nomi
 * (admin qo'shgan) **qoldiriladi** — serverda yo'q narsani
 * jimgina yo'qotmaslik uchun.
 *
 * `TOP_PERCENT` da qo'shimcha shart bor: yomon persentil ham
 * "ma'lumotsiz" hisoblanadi. "Siz eng faol 100% idasiz" maqtov
 * emas, chegara `wrapped.maxTopPercent` da.
 */
function hasCardData(
  card: string,
  view: {
    booksFinished: number;
    pages: number;
    hours: number;
    longestStreak: number;
    longestBook: unknown;
    favoriteCategory: unknown;
    topPercent: number | null;
  },
  rules: Pick<WrappedRules, 'maxTopPercent'>,
): boolean {
  switch (card) {
    case 'BOOKS':
      return view.booksFinished > 0;
    case 'PAGES':
      return view.pages > 0;
    case 'HOURS':
      return view.hours > 0;
    case 'LONGEST_STREAK':
      return view.longestStreak > 0;
    case 'LONGEST_BOOK':
      return view.longestBook !== null;
    case 'FAVORITE_CATEGORY':
      return view.favoriteCategory !== null;
    case 'TOP_PERCENT':
      return view.topPercent !== null && view.topPercent <= rules.maxTopPercent;
    default:
      return true;
  }
}
