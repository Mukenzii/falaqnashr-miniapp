import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, MoreThan, Repository } from 'typeorm';
import { Friendship } from './friendship.entity';
import { LeaderboardAwardService } from './leaderboard-award.service';
import { LeaderboardPeriodRow, LeaderboardPeriodStatus } from './leaderboard-period.entity';
import { LeaderboardWinner, WinnerStatus } from './leaderboard-winner.entity';
import { RankRow, rankRows } from './leaderboard-rank';
import { LeaderboardRules, LeaderboardType, typeKey } from './leaderboard-settings';
import { LeaderboardService, toRankRow } from './leaderboard.service';
import { PeriodRange, periodOf, previousPeriod } from './period-key';
import { AutoAward, PrizeTable } from './prize-settings';
import { PrizesService } from './prizes.service';
import { AuditService } from '@modules/audit/audit.service';
import { SocialSettingsService } from './social-settings.service';
import { REASON_CODES } from '@modules/gamification/anti-cheat-flags';

/**
 * Bir yurishda ko'riladigan eng ko'p hafta.
 *
 * Ish har kuni ishlaydi, ya'ni odatda bitta hafta. Chegara server
 * bir necha kun o'chiq turgan holatni qamraydi.
 */
const MAX_WEEKS_PER_RUN = 4;

/**
 * Qancha orqaga qaraladi (kun).
 *
 * Bundan eski hafta uchun nishon berishning ma'nosi yo'q:
 * foydalanuvchi o'sha haftani allaqachon yopilgan deb biladi.
 */
const MAX_LOOKBACK_DAYS = 35;

/** Bitta `INSERT` dagi eng ko'p qator (bind-parametr chegarasi). */
const INSERT_CHUNK = 500;

/**
 * Bitta tranzaksiyada beriladigan eng ko'p sovrin.
 *
 * Har sovrin bir nechta so'rov (sovrin qatori, nishon, bayram),
 * shuning uchun minglab chempionli hafta bitta tranzaksiyada
 * juda uzoq turardi — uzilsa esa butun hafta boshidan
 * qaytarilardi.
 */
const AWARD_CHUNK = 200;

/**
 * Nomzodlar soni shundan oshsa jurnalga ogohlantirish yoziladi.
 *
 * Hisob xotirada bajariladi (quyida sabab), ya'ni o'sish chegarasi
 * bor. Chegaraga yetganda hisob **to'xtamaydi** — nishon jim
 * qolmasligi kerak — lekin mantiqni SQL ga ko'chirish vaqti
 * kelganini bilib turamiz.
 */
const CANDIDATE_WARN = 20_000;

export interface FriendsChampionResult {
  weeks: number;
  awards: number;
}

interface Champion {
  userId: string;
  points: number;
  minutes: number;
  /** Shu odamning o'z ro'yxatidagi ishtirokchilar soni. */
  participants: number;
}

/**
 * Do'stlar reytingining haftalik chempionlari (social.md §5.4,
 * `autoAward`).
 *
 * Nega alohida ish: do'stlar reytingi **nisbiy** — umumiy
 * jadval yo'q, har foydalanuvchining o'z ro'yxati bor. Shuning
 * uchun `LeaderboardCloseService` (snapshot + global davr) bu
 * yerda ishlamaydi: g'olib "o'z guruhida 1-o'rin" degan shart
 * bo'yicha aniqlanadi.
 *
 * Sovrin — faqat nishon, ya'ni kam uchraydigan resurs emas:
 * bir haftada o'nlab guruh chempioni bo'lishi normal.
 *
 * **Diqqat:** do'stlar reytingi muzlatilmaydi (snapshot yo'q),
 * shuning uchun hafta yopilgandan keyin kelgan oflayn ma'lumot
 * jonli ro'yxatni o'zgartirishi mumkin. Nishon esa bir marta,
 * ish ishlagan paytdagi holat bo'yicha beriladi va qaytarilmaydi.
 */
@Injectable()
export class FriendsChampionService {
  private readonly logger = new Logger(FriendsChampionService.name);

  constructor(
    @InjectRepository(LeaderboardPeriodRow)
    private readonly periods: Repository<LeaderboardPeriodRow>,
    @InjectRepository(LeaderboardWinner)
    private readonly winners: Repository<LeaderboardWinner>,
    @InjectRepository(Friendship)
    private readonly friendships: Repository<Friendship>,
    private readonly dataSource: DataSource,
    private readonly leaderboards: LeaderboardService,
    private readonly prizes: PrizesService,
    private readonly settings: SocialSettingsService,
    private readonly awards: LeaderboardAwardService,
    private readonly audit: AuditService,
  ) {}

  /** Tugagan, lekin hali ko'rilmagan haftalarni ko'rib chiqadi. */
  async awardDue(now: Date = new Date()): Promise<FriendsChampionResult> {
    const result: FriendsChampionResult = { weeks: 0, awards: 0 };

    const rules = await this.settings.getLeaderboards();
    const type = rules.types.get(typeKey('FRIENDS', 'WEEK'));
    const table = await this.prizes.tableFor('FRIENDS', 'WEEK');
    // Tur o'chirilgan, jadval yo'q yoki bo'sh — berilmaydi.
    // `requiresReview: true` ham to'xtatadi: admin ataylab
    // "o'zim ko'raman" degan bo'lsa, ish uning o'rniga qaror
    // qabul qilmasligi kerak. (`autoAward` ni tekshirish ma'nosiz
    // — `parsePrizeRules` do'stlar jadvalida uni har doim
    // to'ldiradi, standart `3`/`50`.)
    if (!type || !type.isEnabled || !table || table.requiresReview || !table.tiers.length) {
      return result;
    }

    // Uzilib qolgan hafta: davr qatori bor, lekin sovrinlar
    // oxirigacha berilmagan (`CLOSED` + chempionlar bor).
    result.awards += await this.resumeUnfinished(table, now);

    const horizon = new Date(now.getTime() - MAX_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
    let range = previousPeriod(periodOf('WEEK', now, rules.weekStartsOn), rules.weekStartsOn);

    for (let step = 0; step < MAX_WEEKS_PER_RUN; step += 1) {
      if (range.endsAt <= horizon) break;

      // Ko'rilgan haftada **to'xtamaymiz**, o'tib ketamiz: bir
      // hafta xato tufayli qolib ketgan bo'lsa, undan yangisi
      // ko'rilgandan keyin ham qaytib kelish imkoni bo'lsin.
      // Chegara `MAX_WEEKS_PER_RUN` — yurish baribir qisqa.
      if (!(await this.processed(range.periodKey))) {
        try {
          const awarded = await this.awardWeek(range, type, rules, table);
          if (awarded.created) {
            result.weeks += 1;
            result.awards += awarded.awards;
          }
        } catch (error) {
          // Bitta hafta xatosi qolganlarini to'xtatmasin.
          this.logger.error(`Do'stlar chempioni aniqlanmadi: ${range.periodKey}`, error as Error);
        }
      }
      range = previousPeriod(range, rules.weekStartsOn);
    }

    if (result.awards > 0) {
      this.logger.log(
        `Do'stlar chempionlari: ${result.weeks} hafta, ${result.awards} ta nishon berildi.`,
      );
    }
    return result;
  }

  /** Shu hafta allaqachon ko'rilganmi. */
  private async processed(periodKey: string): Promise<boolean> {
    const count = await this.periods.countBy({ scope: 'FRIENDS', period: 'WEEK', periodKey });
    return count > 0;
  }

  /**
   * Uzilib qolgan haftalarni oxirigacha yetkazadi.
   *
   * Davr qatori va g'oliblar bitta tranzaksiyada yoziladi,
   * sovrinlar esa bo'laklab — ya'ni yurish o'rtasida uzilsa,
   * davr `CLOSED` holatida chempionlar bilan qolib ketadi.
   * Shu holat bir ma'noli: chempion topilmagan haftada
   * `participants = 0`.
   */
  private async resumeUnfinished(table: PrizeTable, now: Date): Promise<number> {
    const horizon = new Date(now.getTime() - MAX_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
    const pending = await this.periods.find({
      where: {
        scope: 'FRIENDS',
        period: 'WEEK',
        status: LeaderboardPeriodStatus.CLOSED,
        participants: MoreThan(0),
        endsAt: MoreThan(horizon),
      },
      order: { endsAt: 'DESC' },
      take: MAX_WEEKS_PER_RUN,
    });

    let awards = 0;
    for (const period of pending) {
      try {
        this.logger.warn(`Do'stlar chempionlari: ${period.periodKey} davom ettirilmoqda.`);
        awards += await this.grantAll(period);
      } catch (error) {
        this.logger.error(`Do'stlar chempioni berilmadi: ${period.periodKey}`, error as Error);
      }
    }
    return awards;
  }

  /**
   * Bitta hafta: chempionlarni aniqlab, nishonni beradi.
   *
   * Davr qatori **va** g'oliblar bitta tranzaksiyada: qator
   * yaratilib, g'oliblar yozilmay qolsa, hafta "ko'rilgan" deb
   * hisoblanar va nishon abadiy berilmasdi. Sovrinlar esa
   * bo'laklab beriladi (`AWARD_CHUNK`) — uzilgan yurish
   * keyingi kecha qolgan joyidan davom etadi.
   *
   * Chempion topilmagan haftada ham qator yoziladi — aks holda
   * ish har kecha o'sha haftani qaytadan hisoblab yurardi.
   */
  private async awardWeek(
    range: PeriodRange,
    type: LeaderboardType,
    rules: LeaderboardRules,
    table: PrizeTable,
  ): Promise<{ created: boolean; awards: number }> {
    const champions = await this.champions(range, type, rules, table.autoAward as AutoAward);
    const tiers = await this.prizes.renderTiers(table, range);

    const periodId = await this.dataSource.transaction(async (em) => {
      const inserted = await em
        .createQueryBuilder()
        .insert()
        .into(LeaderboardPeriodRow)
        .values({
          scope: 'FRIENDS',
          period: 'WEEK',
          periodKey: range.periodKey,
          startDay: range.startDay,
          endDay: range.endDay,
          startsAt: range.startsAt,
          endsAt: range.endsAt,
          closedAt: new Date(),
          // `ANNOUNCED` sovrinlar berilgandan keyin qo'yiladi:
          // oldin qo'ysak, uzilgan yurish "e'lon qilingan, lekin
          // sovrinsiz" davrni qoldirib ketardi.
          status: LeaderboardPeriodStatus.CLOSED,
          // Do'stlar davrida "ishtirokchilar" degan umumiy raqam
          // yo'q: har g'olibning o'z ro'yxati bor va u g'olib
          // qatorida saqlanadi. Bu yerda — chempionlar soni.
          participants: champions.length,
          tiers,
          requiresReview: false,
          reviewDeadline: null,
        })
        .orIgnore()
        .returning('id')
        .execute();

      const rows = inserted.raw as { id: string }[];
      // Parallel yurish (ikkita worker) bir haftani ikki marta
      // ko'rmasin — unikal indeks ushlaydi.
      if (!Array.isArray(rows) || rows.length === 0) return null;
      if (!champions.length) return rows[0].id;

      const id = rows[0].id;
      // Bo'laklab: chempionlar soni ko'p bo'lsa bitta `INSERT`
      // Postgres'ning bind-parametr chegarasiga (65535) urilib,
      // **butun haftani** yiqitardi.
      for (let from = 0; from < champions.length; from += INSERT_CHUNK) {
        await em.insert(
          LeaderboardWinner,
          champions.slice(from, from + INSERT_CHUNK).map((row) => ({
            periodId: id,
            userId: row.userId,
            // Har chempion **o'z** ro'yxatida birinchi.
            snapshotRank: 1,
            points: row.points,
            minutes: row.minutes,
            participants: row.participants,
            status: WinnerStatus.APPROVED,
          })),
        );
      }
      return id;
    });

    if (!periodId) return { created: false, awards: 0 };
    if (!champions.length) return { created: true, awards: 0 };

    const period = await this.periods.findOneByOrFail({ id: periodId });
    return { created: true, awards: await this.grantAll(period) };
  }

  /**
   * Davrning hamma g'olibiga sovrinni bo'laklab beradi va
   * davrni `ANNOUNCED` qiladi.
   *
   * Har bo'lak o'z tranzaksiyasida; sovrin qatori unikal
   * (`period_id`, `user_id`), shuning uchun yarim bajarilgan
   * yurishni qaytadan boshlash xavfsiz.
   */
  private async grantAll(period: LeaderboardPeriodRow): Promise<number> {
    let awards = 0;
    let after = 0;

    for (;;) {
      const chunk = await this.winners.find({
        where: { periodId: period.id },
        order: { createdAt: 'ASC', id: 'ASC' },
        skip: after,
        take: AWARD_CHUNK,
      });
      if (!chunk.length) break;

      awards += await this.dataSource.transaction((em) =>
        this.awards.grantWinners(em, period, chunk, { rankOf: () => 1 }),
      );
      after += chunk.length;
      if (chunk.length < AWARD_CHUNK) break;
    }

    await this.periods.update(
      { id: period.id, status: LeaderboardPeriodStatus.CLOSED },
      {
        status: LeaderboardPeriodStatus.ANNOUNCED,
        announcedAt: new Date(),
        announcedBy: null,
      },
    );

    // Operatorsiz berilgan sovrin izsiz qolmasin. Jurnal
    // **tranzaksiyalardan keyin**: `AuditService` o'z
    // repository'si bilan ishlaydi.
    if (awards > 0) {
      await this.audit.record({
        actorId: null,
        action: 'LEADERBOARD_ANNOUNCE',
        entityType: 'LEADERBOARD_PERIOD',
        entityId: period.id,
        entityLabel: period.periodKey,
        after: { automatic: true, scope: 'FRIENDS', awardsCreated: awards },
      });
    }
    return awards;
  }

  /**
   * Haftaning chempionlari.
   *
   * Tartib ilovadagi ro'yxat bilan **bir xil manbadan**: xom
   * qatorlar ham, `rankRows` ham jonli ko'rinishdagi funksiyalar.
   * Boshqa hisob boshqa g'olib berardi va foydalanuvchi "men
   * birinchi edim" deganida haq bo'lardi.
   */
  private async champions(
    range: PeriodRange,
    type: LeaderboardType,
    rules: LeaderboardRules,
    auto: AutoAward,
  ): Promise<Champion[]> {
    const rows = await this.leaderboards.periodRows(range);
    if (rows.length < auto.minParticipants) return [];

    // Sovrin uchun **o'z** daqiqa chegarasi. Reytingdagi
    // `minMinutesToAppear` do'stlar uchun 0 (#29.2: yangi do'st
    // ro'yxatda ko'rinishi kerak); shu sonni sovrinda ham
    // ishlatsak, 2 daqiqa o'qigan odam ham ishtirokchi
    // hisoblanar, ustiga-ustak eng ko'p ochkoli bo'lsa 1-o'rinni
    // egallab, haqiqiy nomzodni chempion bo'lishdan to'sardi.
    const prizeType: LeaderboardType = { ...type, minMinutesToAppear: auto.minMinutes };
    const ranked = rows.map(toRankRow('FRIENDS', prizeType, rules.globalParticipationDefault));
    const byId = new Map<string, RankRow>(ranked.map((row) => [row.userId, row]));

    // Nomzod: ro'yxatga kiradi va ochkosi eng kam shartdan oshgan.
    // Ochkosi yetmaganni umuman tekshirib o'tirmaymiz — do'stlar
    // soni qancha bo'lsa ham u chempion bo'lmaydi.
    const candidates = ranked.filter((row) => row.eligible && row.points >= auto.minPoints);
    if (!candidates.length) return [];
    if (candidates.length > CANDIDATE_WARN) {
      this.logger.warn(
        `Do'stlar chempioni: ${candidates.length} ta nomzod — hisobni SQL ga ko'chirish kerak.`,
      );
    }

    const friendsOf = await this.friendsOf(candidates.map((row) => row.userId));
    const champions: Champion[] = [];

    for (const candidate of candidates) {
      const friends = friendsOf.get(candidate.userId);
      // Do'stlari bilan birga ham yetarli odam yo'q — og'ir
      // hisobga kirmaymiz.
      if (!friends || friends.length + 1 < auto.minParticipants) continue;

      const board: RankRow[] = [candidate];
      for (const friendId of friends) {
        const friend = byId.get(friendId);
        // Ochkosi bo'lmagan do'st **ishtirokchi hisoblanmaydi**.
        //
        // Diqqat: jonli ko'rinish bilan farq qiladi — u #29.2 dan
        // keyin hamma do'stni ko'rsatadi. Bu ataylab: `periodRows`
        // butun davrni **bir** so'rovda oladi (har foydalanuvchi
        // uchun alohida so'rov minglab so'rov degani), ya'ni
        // ochkosi yo'q odam bu yerda yo'q. Shu bilan sovrin sharti
        // #29.2 dan oldingiday qoladi — ro'yxatni ochish sovrinni
        // yumshatmaydi. Hujjatda ham shunday yozilgan
        // (`social.md` §4, `ADMIN_PANEL.md` §2.15.1).
        if (friend) board.push(friend);
      }

      const boardRanked = rankRows(board, rules.tieBreak);
      const participants = boardRanked.filter((row) => row.rank !== null).length;
      if (participants < auto.minParticipants) continue;

      const me = boardRanked.find((row) => row.userId === candidate.userId);
      if (me?.rank !== 1) continue;

      champions.push({
        userId: candidate.userId,
        points: me.points,
        minutes: me.minutes,
        participants,
      });
    }

    // Signali bor chempion **o'tkazib yuboriladi** (§5.4
    // tavsiyasi): bu yerda operator ko'rib chiqishi yo'q (har
    // guruhning o'z chempioni bor), ya'ni "keyin hal qilamiz"
    // degan yo'l yo'q. Sovrin — faqat ramziy, shuning uchun
    // o'tkazib yuborish global jadvaldagi kabi butun davrni
    // to'xtatishdan afzal.
    //
    // Tekshiruv **chempionlar bo'yicha**, hamma nomzod bo'yicha
    // emas: aks holda jurnal chempion bo'lmagan odamlarni ham
    // "o'tkazib yuborildi" deb sanab, operatorga bo'rttirilgan
    // raqam ko'rsatardi.
    const flagged = await this.flagged(
      champions.map((row) => row.userId),
      range,
    );
    if (!flagged.size) return champions;

    this.logger.warn(
      `Do'stlar chempioni: ${flagged.size} ta chempion anti-cheat signali tufayli ` +
        `o'tkazib yuborildi (${range.periodKey}).`,
    );
    return champions.filter((row) => !flagged.has(row.userId));
  }

  /** Davr ichida anti-cheat signali olgan nomzodlar. */
  private async flagged(userIds: readonly string[], range: PeriodRange): Promise<Set<string>> {
    if (!userIds.length) return new Set();

    const rows: { user_id: string }[] = await this.friendships.query(
      `SELECT DISTINCT user_id
         FROM activity_sessions
        WHERE user_id = ANY($1::uuid[])
          AND started_at >= $2::timestamptz
          AND started_at < $3::timestamptz
          -- Faqat signal: hisob sababi chempionni chetlatmaydi (§3.7).
          AND NOT (flags <@ $4::text[])`,
      [[...userIds], range.startsAt, range.endsAt, [...REASON_CODES]],
    );
    return new Set(rows.map((row) => row.user_id));
  }

  /** Nomzodlarning do'stlari (bitta so'rov). */
  private async friendsOf(userIds: readonly string[]): Promise<Map<string, string[]>> {
    if (!userIds.length) return new Map();

    const rows: { user_id: string; friend_id: string }[] = await this.friendships.query(
      `SELECT f.user_id, f.friend_id
         FROM friendships f
         JOIN users u ON u.id = f.friend_id AND u.deleted_at IS NULL
        WHERE f.user_id = ANY($1::uuid[])`,
      [[...userIds]],
    );

    const map = new Map<string, string[]>();
    for (const row of rows) {
      const list = map.get(row.user_id);
      if (list) list.push(row.friend_id);
      else map.set(row.user_id, [row.friend_id]);
    }
    return map;
  }
}
