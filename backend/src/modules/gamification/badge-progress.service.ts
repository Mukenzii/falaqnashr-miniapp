import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { BadgeConditionType, BadgeRule, conditionTime } from './badge-rules';
import { GamificationSettingsService } from './gamification-settings.service';
import { UserGamification } from './user-gamification.entity';
import { effectiveYear, targetForYear } from './yearly-challenge';

/**
 * Sessiya hisobga olinishi uchun kerakli eng kam qabul qilingan
 * vaqt (soniya).
 *
 * `> 0` yetarli emas edi: bir soniyalik oraliq ham sessiyani
 * "o'qilgan" qilib ko'rsatar, ya'ni tungi nishonni bir nechta
 * qisqa so'rov bilan yig'ib olish mumkin bo'lardi.
 */
const MIN_COUNTED_SECONDS = 60;

/**
 * Kun chegarasi (`day-key.ts`): o'qish kuni 03:00 da almashadi.
 * Tungi/tonggi oynalar shu chegaraga nisbatan aniqlanadi.
 */
const DAY_BOUNDARY = '03:00';

/**
 * Shart turi uchun o'lchangan qiymat.
 *
 * `null` — **hali o'lchab bo'lmaydi** (manba qurilmagan). Nolga
 * tenglashtirib bo'lmaydi: nol "shart bajarilmadi" degani, ya'ni
 * ilovada "0/25" progress ko'rinar va foydalanuvchi nishonni
 * yig'ib borayotgandek o'ylardi.
 */
export type Measured = number | null;

/**
 * Nishon shartlarini o'lchaydi (BACKEND_API.md §3.7).
 *
 * Bir foydalanuvchi uchun **turi bo'yicha bir marta** o'lchanadi:
 * uchta seriya nishoni (`STREAK_7/30/100`) bitta `STREAK_DAYS`
 * so'roviga tayanadi.
 *
 * Manbasi yo'q shartlar (hozir faqat `LEADERBOARD_RANK`) `null`
 * qaytaradi — nishon qulfligicha qoladi va **hech qachon tasodifan
 * ochilmaydi**.
 */
@Injectable()
export class BadgeProgressService {
  private readonly logger = new Logger(BadgeProgressService.name);
  /** Har shart turi uchun ogohlantirish bir marta yoziladi. */
  private readonly warned = new Set<BadgeConditionType>();

  constructor(
    private readonly dataSource: DataSource,
    private readonly settings: GamificationSettingsService,
  ) {}

  /**
   * Nishonlar talab qilgan har bir shart turini o'lchaydi.
   *
   * `em` — chaqiruvchining tranzaksiyasi. Alohida ulanishdan
   * o'qilsa, o'sha tranzaksiyada endigina yozilgan daqiqalar
   * ko'rinmas edi (ochilish heartbeat ichida tekshiriladi), va
   * qator qulfi ushlab turilgan holda ikkinchi ulanish olish
   * hovuz tiqilishiga olib kelardi.
   */
  async measure(
    userId: string,
    badges: readonly BadgeRule[],
    state: UserGamification,
    em?: EntityManager,
  ): Promise<Map<string, Measured>> {
    const manager = em ?? this.dataSource.manager;
    const result = new Map<string, Measured>();
    // Kalit — tur **va parametrlar**: `SESSIONS_AFTER_TIME`
    // 22:00 va 23:00 uchun turli javob beradi.
    for (const badge of badges) {
      const key = measureKey(badge);
      if (!result.has(key)) {
        result.set(key, await this.one(manager, userId, badge, state));
      }
    }
    return result;
  }

  private async one(
    em: EntityManager,
    userId: string,
    badge: BadgeRule,
    state: UserGamification,
  ): Promise<Measured> {
    switch (badge.conditionType) {
      case 'STREAK_DAYS':
        // Eng uzuni, joriysi emas: 100 kunlik seriyani qo'lga
        // kiritib keyin uzgan odam nishonni yo'qotmasligi kerak.
        return state.streakBest;
      case 'BOOKS_OPENED':
        return this.countOpenedBooks(em, userId);
      case 'BOOKS_FINISHED':
        return this.countFinishedBooks(em, userId, false);
      case 'AUDIOBOOKS_FINISHED':
        return this.countFinishedBooks(em, userId, true);
      case 'MINUTES_TOTAL':
        return this.totalMinutes(em, userId);
      case 'REVIEWS_APPROVED':
        return this.countReviews(em, userId);
      case 'SESSIONS_AFTER_TIME':
      case 'SESSIONS_BEFORE_TIME':
        return this.countSessionsByTime(em, userId, badge);
      case 'YEARLY_CHALLENGE_DONE':
        return this.yearlyDone(em, userId);
      case 'HIGHLIGHTS_COUNT':
        return this.countHighlights(em, userId);
      default:
        // Manbasi hali qurilmagan shart.
        if (!this.warned.has(badge.conditionType)) {
          this.warned.add(badge.conditionType);
          this.logger.warn(
            `\`${badge.conditionType}\` sharti hali o'lchanmaydi — ` +
              `\`${badge.code}\` nishoni qulfligicha qoladi.`,
          );
        }
        return null;
    }
  }

  /**
   * Ochilgan kitoblar.
   *
   * Manba — **sessiyalar**, `reading_progress` emas: progress
   * qatorini mijoz bitta so'rov bilan yasaydi
   * (`PUT /books/:id/progress`), ya'ni u yerdan sanash nishonni
   * bir necha HTTP chaqiruvida yig'ib olishga imkon berardi.
   * Sessiyada esa anti-cheatdan o'tgan vaqt bo'lishi shart.
   */
  private async countOpenedBooks(em: EntityManager, userId: string): Promise<number> {
    const [row] = await em.query(
      `SELECT COUNT(DISTINCT s.book_id)::int AS total
         FROM activity_sessions s
        WHERE s.user_id = $1::uuid AND s.accepted_seconds >= $2::int`,
      [userId, MIN_COUNTED_SECONDS],
    );
    return Number(row?.total ?? 0);
  }

  /**
   * Tugatilgan kitoblar.
   *
   * Manba — **yong'oq ledgeri**: `BOOK:{user}:{kitob}` kaliti
   * faqat `BookProgressService.check()` ikkala shartdan
   * (foiz chegarasi **va** `minFinishShare` vaqt ulushi) o'tgandan
   * keyin yoziladi, yoki v2 gacha tugatilganlarni band qilgan
   * migratsiyadan keladi.
   *
   * `reading_progress.finishedAt` dan sanash mumkin emas edi:
   * uni mijoz `{"percent": 100}` deb bitta so'rovda qo'yadi
   * (`LibraryService.countsAsFinished` EBOOK uchun foizni
   * shartsiz qabul qiladi), ya'ni hech narsa o'qimasdan nishon
   * ham, uning yong'og'i ham olinardi — 5c-4 da qurilgan vaqt
   * tekshiruvini butunlay aylanib o'tgan holda.
   *
   * `audioOnly` — tugatilganlar ichidan foydalanuvchi haqiqatan
   * tinglagani (qabul qilingan audio vaqti bor): kalit formatni
   * saqlamaydi, chunki kitob formatdan qat'i nazar bir marta
   * tugatiladi.
   *
   * Marafon va profil bilan **bir xil** shart: faqat
   * `BOOK_FINISHED` kodli, bekor qilinmagan yozuvlar.
   * Migratsiya band qilgan (`ADMIN_ADJUSTMENT`) yozuvlar
   * tekshirilmagan manbadan keladi, ya'ni nishon va uning
   * yong'og'ini ularga bog'lab bo'lmaydi.
   */
  private async countFinishedBooks(
    em: EntityManager,
    userId: string,
    audioOnly: boolean,
  ): Promise<number> {
    const [row] = await em.query(
      `WITH finished AS (
         SELECT split_part(l.idempotency_key, ':', 3) AS book_id
           FROM acorn_ledger l
          WHERE l.user_id = $1::uuid
            AND l.idempotency_key LIKE 'BOOK:' || $1::text || ':%'
            AND l.code = 'BOOK_FINISHED'
            AND NOT EXISTS (
                  SELECT 1 FROM acorn_ledger r
                   WHERE r.reverses_id = l.id
                     AND r.user_id = l.user_id
                     AND r.code = 'SESSION_REVERSAL'
                )
       )
       SELECT COUNT(DISTINCT f.book_id)::int AS total
         FROM finished f
        WHERE $2::boolean = false
           OR EXISTS (
                SELECT 1 FROM activity_sessions s
                 WHERE s.user_id = $1::uuid
                   AND s.book_id::text = f.book_id
                   AND s.format = 'AUDIO'
                   AND s.accepted_seconds >= $3::int
              )`,
      [userId, audioOnly, MIN_COUNTED_SECONDS],
    );
    return Number(row?.total ?? 0);
  }

  /**
   * Hisoblangan iqtiboslar (`QUOTE_LOVER` — 25 ta, §3.26).
   *
   * Manba — **yong'oq ledgeri**, `highlights` jadvali emas. Sabab
   * `countOpenedBooks` dagi bilan bir xil: iqtibos qatorini mijoz
   * bitta so'rov bilan yasaydi, ya'ni jadvaldan sanash nishonni
   * 25 ta HTTP chaqiruvida yig'ib olishga imkon berardi. Ledgerda
   * esa yozuv faqat qoidadan o'tgan iqtibos uchun bo'ladi: matn
   * yetarli uzunlikda, kunlik chegara (10) ichida va v2 dan keyin
   * yaratilgan. Kalit ham **mazmunga barqaror**
   * (`HighlightsService.idempotencyKeyFor`), ya'ni o'chirib qayta
   * yaratish yangi yozuv bermaydi.
   *
   * Shu bilan Q18 ham bajariladi: ilk sinxronda kelgan eski Hive
   * iqtiboslari yong'oq olmaydi, demak nishon hisobiga ham
   * kirmaydi — alohida sana sozlamasi kerak emas.
   *
   * Narxi: kunlik chegaradan oshgan va qisqa matnli iqtiboslar
   * sanalmaydi, ya'ni nishon kamida uch kunda ochiladi.
   * `HIGHLIGHT` reytingga kirmaydi (`countsForLeaderboard: false`),
   * shuning uchun bu ortiqcha qattiqlik emas — nishonning qiymati
   * yig'ilgan odatda, bir kundagi portlashda emas.
   */
  private async countHighlights(em: EntityManager, userId: string): Promise<number> {
    const [row] = await em.query(
      `SELECT COUNT(*)::int AS total
         FROM acorn_ledger l
        WHERE l.user_id = $1::uuid
          AND l.code = 'HIGHLIGHT'
          AND NOT EXISTS (
                SELECT 1 FROM acorn_ledger r
                 WHERE r.reverses_id = l.id
                   AND r.user_id = l.user_id
                   AND r.code = 'SESSION_REVERSAL'
              )`,
      [userId],
    );
    return Number(row?.total ?? 0);
  }

  /**
   * Yillik marafon yakunlanganmi (§3.9).
   *
   * `1` — yakunlangan, `0` — yo'q (nishonning `target` i 1).
   * Kitoblar **yong'oq ledgeridan** sanaladi, ya'ni foiz va
   * vaqt ulushi shartidan o'tganlari: migratsiya band qilgan
   * (`ADMIN_ADJUSTMENT`) va bekor qilingan yozuvlar kirmaydi —
   * sabablari `ActivityHistoryService.booksFinished` da.
   */
  private async yearlyDone(em: EntityManager, userId: string): Promise<number> {
    const rules = await this.settings.getYearlyChallenge();
    const year = effectiveYear(rules);
    const [row] = await em.query(
      `SELECT COUNT(DISTINCT split_part(l.idempotency_key, ':', 3))::int AS total
         FROM acorn_ledger l
        WHERE l.user_id = $1::uuid
          AND l.idempotency_key LIKE 'BOOK:' || $1::text || ':%'
          AND l.code = 'BOOK_FINISHED'
          AND NOT EXISTS (
                SELECT 1 FROM acorn_ledger r
                 WHERE r.reverses_id = l.id
                   AND r.user_id = l.user_id
                   AND r.code = 'SESSION_REVERSAL'
              )
          AND l.day_key >= $2::date AND l.day_key <= $3::date`,
      [userId, `${year}-01-01`, `${year}-12-31`],
    );
    // Maqsad yil bo'yicha (2026 — 4 kitob): karta progressi va
    // nishon sharti **bitta sondan** kelishi kerak.
    //
    // Sanoq esa **faqat tekshirilgan** ledger yozuvlaridan — eski
    // ilovadagi o'qishlar kartada ko'rinadi, lekin nishon
    // bermaydi ("yong'oq, nishon va seriya orqaga qarab
    // berilmaydi", A2 qarori).
    return Number(row?.total ?? 0) >= targetForYear(rules, year) ? 1 : 0;
  }

  private async totalMinutes(em: EntityManager, userId: string): Promise<number> {
    const [row] = await em.query(
      `SELECT COALESCE(SUM(valid_minutes), 0)::int AS total
         FROM daily_activity WHERE user_id = $1::uuid`,
      [userId],
    );
    return Number(row?.total ?? 0);
  }

  /**
   * **Tasdiqlangan** sharhlar soni (`REVIEWS_APPROVED`).
   *
   * Yashirilgan sharh sanalmaydi: aks holda nishon spam yozib
   * ham olinardi. `PENDING` ham sanalmaydi — shart nomi
   * "tasdiqlangan" deb turadi va `POST` rejimida sharh darhol
   * ko'rinsa ham moderator uni keyin yashirishi mumkin.
   *
   * Moderatsiyadan oldin berilgan nishon **qaytarilmaydi**:
   * nishon hech qachon olinmaydi (migratsiyada eski sharhlar
   * `APPROVED` bo'ldi, ya'ni ular baribir sanaladi).
   */
  private async countReviews(em: EntityManager, userId: string): Promise<number> {
    const [row] = await em.query(
      `SELECT COUNT(*)::int AS total
         FROM reviews
        WHERE "userId" = $1::uuid AND deleted_at IS NULL AND status = 'APPROVED'`,
      [userId],
    );
    return Number(row?.total ?? 0);
  }

  /**
   * Belgilangan vaqtdan keyin/oldin o'qilgan **kechalar/tonglar**.
   *
   * Oyna o'qish kuni ichida (03:00 chegarasi):
   * - "22:00 dan keyin" → `22:00–03:00`, ya'ni yarim tundan
   *   o'tadi. Faqat `>= 22:00` deb qaralsa, soat 01:00 da
   *   o'qigan eng tipik tungi kitobxon sanalmasdi.
   * - "07:00 gacha" → `03:00–07:00`. Soat 01:00 dagi sessiya
   *   tonggi emas, o'tgan kunning kechasi.
   *
   * **Har doim alohida kunlar bo'yicha** sanaladi, sozlamadagi
   * `distinctNights` dan qat'i nazar. `started_at` mijozdan
   * keladi va 24 soat orqaga siljitilishi mumkin: oddiy
   * `COUNT(*)` bo'lsa, kunduzi o'ntalab "kechagi 23:00" sessiyasi
   * ochib, tungi nishonni bir zarbada yig'ib olish mumkin edi.
   * Kun bo'yicha guruhlash buni kuniga bittaga tushiradi.
   * Shartnomadagi `distinctNights` bayrog'i shu sababli
   * kuchaytirildi — Q2 da u faqat `NIGHT_READER` uchun aytilgan.
   *
   * Vaqt **Toshkent** bo'yicha: foydalanuvchi "soat 22:00 dan
   * keyin" ni o'z soatida tushunadi.
   */
  private async countSessionsByTime(
    em: EntityManager,
    userId: string,
    badge: BadgeRule,
  ): Promise<Measured> {
    const time = conditionTime(badge.conditionParams);
    // Oyna kun chegarasining ichida bo'lishi shart. `01:00`
    // berilsa "keyin" oynasi (`>= 01:00 OR < 03:00`) **butun
    // sutkani** qamrab olar, "gacha" oynasi esa
    // (`< 01:00 AND >= 03:00`) hech qachon rost bo'lmasdi.
    if (time === null || time <= DAY_BOUNDARY) {
      this.logger.warn(
        `\`${badge.code}\` nishonining \`time\` parametri yaroqsiz ` +
          `(kun chegarasi ${DAY_BOUNDARY} dan keyin bo'lishi kerak) — qulfligicha qoladi.`,
      );
      return null;
    }

    const after = badge.conditionType === 'SESSIONS_AFTER_TIME';
    const local = `(s.started_at AT TIME ZONE 'Asia/Tashkent')`;
    const window = after
      ? `(${local}::time >= $2::time OR ${local}::time < '${DAY_BOUNDARY}'::time)`
      : `(${local}::time < $2::time AND ${local}::time >= '${DAY_BOUNDARY}'::time)`;

    const [row] = await em.query(
      `SELECT COUNT(DISTINCT ((${local} - interval '3 hours')::date))::int AS total
         FROM activity_sessions s
        WHERE s.user_id = $1::uuid
          AND s.accepted_seconds >= $3::int
          AND ${window}`,
      [userId, time, MIN_COUNTED_SECONDS],
    );
    return Number(row?.total ?? 0);
  }
}

/** O'lchov kaliti — bir xil shart ikki marta so'ralmasin. */
export function measureKey(badge: BadgeRule): string {
  return `${badge.conditionType}:${JSON.stringify(badge.conditionParams)}`;
}
