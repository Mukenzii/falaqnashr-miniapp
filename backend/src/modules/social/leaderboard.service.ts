import { createHash } from 'crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LocalizedText, currentLang, localize } from '@common/localization';
import { AcornLedger } from '@modules/gamification/acorn-ledger.entity';
import { FlagView, flagViews } from '@modules/gamification/anti-cheat-flags';
import { DayKey, previousDayKey, toDayKey } from '@modules/gamification/day-key';
import { Friendship } from './friendship.entity';
import {
  LeaderboardRules,
  LeaderboardScope,
  LeaderboardType,
  Visibility,
  typeKey,
} from './leaderboard-settings';
import { RegionsService } from '@modules/settings/regions.service';
import { Region } from '@modules/settings/regions';
import { anonymousName, displayName, initialsOf } from './leaderboard-name';
import { NextTargetView, RankRow, RankedRow, nextTargetOf, rankRows } from './leaderboard-rank';
import { rowSubtitle } from './leaderboard-subtitle';
import {
  LeaderboardPeriod,
  PeriodRange,
  periodByKey,
  periodOf,
  periodVars,
  remainingDays,
} from './period-key';
import { renderTemplateByLocale } from './referral-settings';
import { PrizesService } from './prizes.service';
import { SocialSettingsService } from './social-settings.service';

/** `limit` ning mutlaq chegarasi (§3.14). */
const MAX_LIMIT = 100;

export interface LeaderboardQuery {
  scope: LeaderboardScope;
  period: LeaderboardPeriod;
  periodKey?: string;
  limit?: number;
}

export interface LeaderboardItem {
  rank: number;
  userId: string;
  displayName: string | LocalizedText;
  initials: string;
  avatarUrl: string | null;
  regionCode: string | null;
  regionName: string | null;
  points: number;
  subtitle: LocalizedText | null;
  isMe: boolean;
  trend: string;
}

export interface LeaderboardView {
  scope: string;
  period: string;
  periodKey: string;
  startsAt: Date;
  endsAt: Date;
  remainingDays: number;
  participants: number;
  prizeBanner: {
    eyebrow: LocalizedText | null;
    text: LocalizedText;
    prizesUrl: string | null;
  } | null;
  items: LeaderboardItem[];
  me: { rank: number | null; points: number; nextTarget?: NextTargetView | null };
}

/** `GET /admin/leaderboards/current` qatori (social.md §7). */
export interface AdminLeaderboardItem {
  rank: number;
  userId: string;
  displayName: string | LocalizedText;
  fullName: string | null;
  phone: string | null;
  points: number;
  minutes: number;
  visibility: Visibility;
  flags: FlagView[];
}

/**
 * Admin kartadagi bitta o'rin (`moderation.md` §2.1,
 * `leaderboardRanks[]`).
 */
export interface UserRankView {
  scope: LeaderboardScope;
  period: LeaderboardPeriod;
  periodKey: string;
  /** `null` — ro'yxatga kirmaydi (bloklangan, `HIDDEN`, daqiqasi kam). */
  rank: number | null;
  points: number;
}

/** Snapshot qatori (yopilgan davr). */
interface SnapshotRow {
  user_id: string;
  rank: number;
  points: number;
  minutes: number;
  full_name: string | null;
  avatar_url: string | null;
  region_code: string | null;
  visibility: Visibility | null;
  streak: number | null;
  /** Chetlatish **hozir** kuchdami (muddati tekshirilgan). */
  banned_global: boolean | null;
}

/** Bitta qator — baza so'rovidan. */
export interface QueryRow {
  user_id: string;
  points: number;
  points_before: number;
  reached_at: string | null;
  reached_before: string | null;
  books: string;
  minutes: number;
  minutes_before: number;
  minutes_yesterday: number;
  full_name: string | null;
  avatar_url: string | null;
  region_code: string | null;
  phone: string | null;
  visibility: Visibility | null;
  streak: number | null;
  banned_global: boolean | null;
  banned_friends: boolean | null;
}

/**
 * Reyting (BACKEND_API.md §3.14).
 *
 * Ochko — davrdagi `countsForLeaderboard = true` ledger
 * yozuvlari yig'indisi (Qaror Q4: faqat faollik). Davr chegarasi
 * kun chegarasi bilan bir xil, shuning uchun so'rov indekslangan
 * `day_key` oralig'i bo'yicha ketadi va alohida hisob jadvali
 * kerak emas.
 *
 * Hammasi **bitta** so'rovda: ochko, kechagi ochko (trend uchun),
 * daqiqalar va qator statistikasi. §3.14 Redis sorted set'ni
 * tavsiya qiladi; u hozirgi hajmda hali kerak emas va ikkinchi
 * haqiqat manbai bo'lardi.
 */
@Injectable()
export class LeaderboardService {
  constructor(
    @InjectRepository(AcornLedger)
    private readonly ledger: Repository<AcornLedger>,
    @InjectRepository(Friendship)
    private readonly friendships: Repository<Friendship>,
    private readonly settings: SocialSettingsService,
    private readonly prizes: PrizesService,
    private readonly regions: RegionsService,
  ) {}

  async view(userId: string, query: LeaderboardQuery): Promise<LeaderboardView> {
    const rules = await this.settings.getLeaderboards();
    const type = rules.types.get(typeKey(query.scope, query.period));
    const range = this.range(query, rules);

    const base = {
      scope: query.scope.toLowerCase(),
      period: query.period.toLowerCase(),
      periodKey: range.periodKey,
      startsAt: range.startsAt,
      endsAt: range.endsAt,
      remainingDays: remainingDays(range),
    };

    // O'chirilgan turga ham `200` qaytadi (§3.14): ilova oltala
    // tabni so'raydi va `404` ni xatolik deb ko'rsatardi.
    if (!type || !type.isEnabled) {
      const points = await this.myPoints(userId, range);
      return { ...base, participants: 0, prizeBanner: null, items: [], me: { rank: null, points } };
    }

    // Yopilgan davr **muzlatilgan**: javob snapshotdan yig'iladi.
    // Jonli hisob bu yerda noto'g'ri bo'lardi — sessiyani bekor
    // qilish yoki admin tuzatishi sovrin tarqatilgandan keyin
    // ham o'rinni o'zgartirib yuborardi (§4.6).
    // Davr hali tugamagan bo'lsa snapshot bo'lishi mumkin emas —
    // eng issiq so'rov (joriy hafta/oy) ikkita bo'sh so'rov
    // qilmasin.
    if (query.scope === 'GLOBAL' && range.endsAt <= new Date()) {
      const frozen = await this.frozen(userId, query, range, type, rules, base);
      if (frozen) return frozen;
    }

    const rows = await this.rows(userId, query.scope, range);
    const ranked = rankRows(
      rows.map(toRankRow(query.scope, type, rules.globalParticipationDefault)),
      rules.tieBreak,
    );
    const byId = new Map(ranked.map((row) => [row.userId, row]));
    const facts = new Map(rows.map((row) => [row.user_id, row]));

    const ordered = ranked
      .filter((row) => row.rank !== null)
      .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
    const me = byId.get(userId) ?? null;

    // `nextTarget.userName` — **majburiy** satr (§3.14): ilova
    // undan "{name}ga yetish uchun {n} yong'oq" yasaydi. Maqsad
    // anonim bo'lsa ham ism kerak — shablon natijasi ("Kitobxon
    // #4821") beriladi, bo'sh satr emas.
    const nameOf = (row: RankedRow): string => {
      const name = this.nameFor(row.userId, facts.get(row.userId), query.scope, rules);
      return typeof name === 'string' ? name : localize(name, currentLang());
    };

    const limit = this.limit(query, type);
    const items = this.items(
      ordered,
      facts,
      userId,
      query.scope,
      rules,
      type,
      limit,
      range.periodKey,
      await this.regionMap(),
    );

    const nextTarget = nextTargetOf(ordered, me, type.nextTarget, nameOf);

    return {
      ...base,
      participants: ordered.length,
      prizeBanner: await this.banner(type, range),
      items,
      me: {
        rank: me?.rank ?? null,
        // `Math.max(0, …)`: `myPoints()` ham shunday qiladi.
        // Do'stlar reytingida so'rovchi endi **har doim** qatorda
        // bo'ladi, ya'ni fallback ishlamaydi — ikki yo'l bir xil
        // javob berishi kerak.
        points: Math.max(0, me?.points ?? (await this.myPoints(userId, range))),
        ...(nextTarget === undefined ? {} : { nextTarget }),
      },
    };
  }

  /**
   * Admin uchun joriy **global** reyting (social.md §7).
   *
   * Tartib va tarkib ilovadagi bilan **bir xil**: operator
   * foydalanuvchi ko'rayotgan ro'yxatni tekshiradi, boshqa
   * saralash boshqa savollarga javob berardi. Farqi — ism,
   * telefon va anti-cheat signallari qo'shiladi.
   */
  async adminCurrent(
    period: LeaderboardPeriod,
    filter: { page: number; limit: number; skip: number; search?: string },
  ): Promise<{ range: PeriodRange; participants: number; items: AdminLeaderboardItem[] }> {
    const rules = await this.settings.getLeaderboards();
    const type = rules.types.get(typeKey('GLOBAL', period));
    const range = periodOf(period, new Date(), rules.weekStartsOn);
    if (!type) {
      return { range, participants: 0, items: [] };
    }

    const { ordered, facts } = await this.rankedGlobal(range, type, rules);

    const search = filter.search?.trim().toLowerCase();
    const matched = search
      ? ordered.filter((row) => {
          const fact = facts.get(row.userId);
          const name = this.nameFor(row.userId, fact, 'GLOBAL', rules);
          const shown = typeof name === 'string' ? name : localize(name, currentLang());
          return [fact?.full_name, fact?.phone, shown].some((value) =>
            value?.toLowerCase().includes(search),
          );
        })
      : ordered;

    const page = matched.slice(filter.skip, filter.skip + filter.limit);
    const flags = await this.periodFlags(
      page.map((row) => row.userId),
      range,
    );

    return {
      range,
      participants: matched.length,
      items: page.map((row) => {
        const fact = facts.get(row.userId);
        return {
          rank: row.rank as number,
          userId: row.userId,
          displayName: this.nameFor(row.userId, fact, 'GLOBAL', rules),
          fullName: fact?.full_name ?? null,
          phone: fact?.phone ?? null,
          points: row.points,
          minutes: row.minutes,
          visibility: effectiveVisibility(fact, rules.globalParticipationDefault),
          flags: flagViews(flags.get(row.userId)),
        };
      }),
    };
  }

  /**
   * Global reytingning **to'liq** tartiblangan ro'yxati.
   *
   * Admin ko'rinishi va davr yopilishi bir xil tartibni olishi
   * shart: snapshot boshqacha hisoblansa, operator ko'rgan
   * ro'yxat bilan sovrin oluvchilar ajralib ketardi.
   */
  async rankedGlobal(
    range: PeriodRange,
    type: LeaderboardType,
    rules: LeaderboardRules,
  ): Promise<{ ordered: RankedRow[]; facts: Map<string, QueryRow> }> {
    const rows = await this.rows(null, 'GLOBAL', range);
    const ordered = rankRows(
      rows.map(toRankRow('GLOBAL', type, rules.globalParticipationDefault)),
      rules.tieBreak,
    )
      .filter((row) => row.rank !== null)
      .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));

    return { ordered, facts: new Map(rows.map((row) => [row.user_id, row])) };
  }

  /**
   * Foydalanuvchining **joriy** davrlardagi o'rni (admin kartasi,
   * `moderation.md` §2.1).
   *
   * Tartib va eligibility ilovadagi `view()` bilan **bir xil** yo'ldan
   * hisoblanadi (`rows` + `rankRows`): operator foydalanuvchi ko'rayotgan
   * o'rinni ko'rishi kerak. "Mendan yuqorilarni sanash" degan arzon
   * SQL ham mumkin edi, lekin u chetlatish, `HIDDEN` va
   * `minMinutesToAppear` qoidalarini ikkinchi marta takrorlardi.
   *
   * Yopilgan davr snapshot'i bu yerda **ishlatilmaydi**: karta joriy
   * holatni ko'rsatadi, joriy davrda esa snapshot bo'lishi mumkin emas.
   *
   * So'rovlar ketma-ket ketadi (yoqilgan tur soni ≤ 6): parallel
   * yuborilsa bitta karta ochilishi bazaga bir vaqtda oltita yig'ma
   * skaner qo'yardi.
   */
  async currentRanks(userId: string): Promise<UserRankView[]> {
    const rules = await this.settings.getLeaderboards();
    const now = new Date();
    const views: UserRankView[] = [];

    for (const type of rules.types.values()) {
      if (!type.isEnabled) {
        continue;
      }
      const range = periodOf(type.period, now, rules.weekStartsOn);
      const rows = await this.rows(userId, type.scope, range);
      const me = rankRows(
        rows.map(toRankRow(type.scope, type, rules.globalParticipationDefault)),
        rules.tieBreak,
      ).find((row) => row.userId === userId);

      views.push({
        scope: type.scope,
        period: type.period,
        periodKey: range.periodKey,
        rank: me?.rank ?? null,
        // `Math.max(0, …)` — `view()` dagi bilan bir xil: manfiy
        // tuzatishlar yig'indisi ochkoni nolning ostiga tushirmasin.
        points: Math.max(0, me?.points ?? 0),
      });
    }

    return views;
  }

  /**
   * Davrdagi **barcha** xom qatorlar (do'stlar sovrini uchun).
   *
   * Do'stlar reytingi nisbiy: har foydalanuvchining ro'yxati
   * o'zining do'stlaridan tuziladi. Har biri uchun alohida so'rov
   * qilish minglab so'rov degani, shuning uchun davrning hamma
   * qatori bir marta olinadi va guruhlar xotirada tuziladi.
   */
  async periodRows(range: PeriodRange): Promise<QueryRow[]> {
    return this.rows(null, 'FRIENDS', range);
  }

  /** Davrdagi sessiyalarda uchragan anti-cheat bayroqlari. */
  private async periodFlags(
    userIds: readonly string[],
    range: PeriodRange,
  ): Promise<Map<string, string[]>> {
    if (!userIds.length) return new Map();

    const rows: { user_id: string; flags: string[] }[] = await this.ledger.query(
      `SELECT user_id, array_agg(DISTINCT f) AS flags
         FROM activity_sessions s, unnest(s.flags) AS f
        WHERE s.user_id = ANY($1::uuid[])
          AND s.started_at >= $2::timestamptz
          AND s.started_at < $3::timestamptz
        GROUP BY user_id`,
      [userIds, range.startsAt, range.endsAt],
    );
    return new Map(rows.map((row) => [row.user_id, row.flags]));
  }

  /**
   * Yopilgan davr javobi — snapshotdan.
   *
   * Davr hali yopilmagan bo'lsa `null` qaytadi va jonli hisob
   * ishlaydi.
   */
  private async frozen(
    userId: string,
    query: LeaderboardQuery,
    range: PeriodRange,
    type: LeaderboardType,
    rules: LeaderboardRules,
    base: Omit<LeaderboardView, 'participants' | 'prizeBanner' | 'items' | 'me'>,
  ): Promise<LeaderboardView | null> {
    const today = toDayKey(new Date());
    const rows: SnapshotRow[] = await this.ledger.query(
      `SELECT s.user_id,
              s.rank,
              s.points,
              s.minutes,
              u."fullName" AS full_name,
              u."avatarUrl" AS avatar_url,
              u.region_code AS region_code,
              g.leaderboard_visibility AS visibility,
              g.streak_current AS streak,
              (g.leaderboard_ban_global
                 AND (g.leaderboard_ban_until IS NULL OR g.leaderboard_ban_until >= $3::date))
                AS banned_global
         FROM leaderboard_periods p
         JOIN leaderboard_snapshots s ON s.period_id = p.id
         JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL
         LEFT JOIN user_gamification g ON g.user_id = s.user_id
        WHERE p.scope = 'GLOBAL' AND p.period = $1 AND p.period_key = $2
        ORDER BY s.rank ASC`,
      [range.period, range.periodKey, today],
    );
    if (!rows.length) {
      const closed = await this.ledger.query(
        `SELECT 1 FROM leaderboard_periods
          WHERE scope = 'GLOBAL' AND period = $1 AND period_key = $2 LIMIT 1`,
        [range.period, range.periodKey],
      );
      if (!Array.isArray(closed) || closed.length === 0) return null;
    }

    const facts = new Map(rows.map((row) => [row.user_id, toQueryRow(row)]));
    const all: RankedRow[] = rows.map((row) => ({
      userId: row.user_id,
      points: row.points,
      pointsBefore: row.points,
      reachedAt: 0,
      reachedBefore: 0,
      minutes: row.minutes,
      minutesBefore: row.minutes,
      eligible: true,
      // O'rin **muzlatilgan**: snapshotdagi raqam o'zgarmaydi.
      rank: row.rank,
      // Muzlatilgan davrda harakat yo'q.
      trend: 'SAME',
    }));

    // Maxfiylik qoidalari **hozirgi** sozlamaga qarab qo'llanadi,
    // snapshotdagi holatga emas: foydalanuvchi bugun "meni
    // ko'rsatma" desa, u tarixdan ham yashirinishni kutadi.
    // Qatorlar faqat ro'yxatdan olib tashlanadi — qolganlarning
    // o'rni qayta raqamlanmaydi, chunki natija muzlatilgan.
    const visible = all.filter((row) => {
      const fact = facts.get(row.userId);
      if (fact?.banned_global) return false;
      return effectiveVisibility(fact, rules.globalParticipationDefault) !== 'HIDDEN';
    });
    // O'zini har doim ko'radi: bu o'zining tarixiy natijasi.
    // Snapshotda bo'lmasa (daqiqasi yetmagan, yashirin yoki
    // chetlatilgan) ochkosi jonli hisoblanadi — aks holda
    // "keyingi maqsad" nolga nisbatan o'lchanib, butun boshqa
    // raqam chiqarardi.
    const myPoints = await this.myPoints(userId, range);
    const me: RankedRow | null =
      all.find((row) => row.userId === userId) ??
      (myPoints > 0
        ? {
            userId,
            points: myPoints,
            pointsBefore: myPoints,
            reachedAt: 0,
            reachedBefore: 0,
            minutes: 0,
            minutesBefore: 0,
            eligible: false,
            rank: null,
            trend: 'SAME',
          }
        : null);
    const nameOf = (row: RankedRow): string => {
      const name = this.nameFor(row.userId, facts.get(row.userId), 'GLOBAL', rules);
      return typeof name === 'string' ? name : localize(name, currentLang());
    };
    const nextTarget = nextTargetOf(visible, me, type.nextTarget, nameOf);

    return {
      ...base,
      // Ishtirokchilar soni — **tarixiy fakt**: keyin kimdir
      // yashirinsa ham davrdagi raqam o'zgarmaydi.
      participants: all.length,
      prizeBanner: await this.banner(type, range, true),
      items: this.items(
        visible,
        facts,
        userId,
        'GLOBAL',
        rules,
        type,
        this.limit(query, type),
        range.periodKey,
        await this.regionMap(),
      ),
      me: {
        rank: me?.rank ?? null,
        points: me?.points ?? myPoints,
        ...(nextTarget === undefined ? {} : { nextTarget }),
      },
    };
  }

  /** Davr: so'rovdagi kalit yoki joriy davr. */
  private range(query: LeaderboardQuery, rules: LeaderboardRules): PeriodRange {
    if (!query.periodKey) {
      return periodOf(query.period, new Date(), rules.weekStartsOn);
    }
    const range = periodByKey(query.period, query.periodKey, rules.weekStartsOn);
    if (!range) {
      throw new BadRequestException('social.invalid_period_key');
    }
    return range;
  }

  /**
   * Qatorlar soni.
   *
   * Mijoz so'ragan `limit` 100 bilan cheklanadi (§3.14), adminning
   * `topListSize` i esa o'z chegarasida (5–500) qoladi: aks holda
   * "200 ta ko'rsat" deb saqlangan sozlama jimgina 100 ga
   * qisqarardi.
   */
  private limit(query: LeaderboardQuery, type: LeaderboardType): number {
    if (query.limit === undefined) return type.topListSize;
    return Math.min(Math.max(1, query.limit), MAX_LIMIT);
  }

  /**
   * Ro'yxat qatorlari.
   *
   * `limit` **berilganda** so'rovchi top N ichida bo'lmasa,
   * oxirgi qator uning o'z qatori bilan almashtiriladi (§3.14) —
   * "Yutuqlar" ekrani uchta qator so'raydi va o'zini ko'rishi
   * kerak.
   */
  /** Kod → viloyat. Sozlama servisi o'zi keshlaydi. */
  private async regionMap(): Promise<ReadonlyMap<string, Region>> {
    const regions = await this.regions.all();
    return new Map(regions.map((region) => [region.code, region]));
  }

  /**
   * Qator uchun viloyat: **kod va nom ikkisi ham** qaytadi (Qaror
   * Q6). Nom har safar joriy ro'yxatdan olinadi — snapshot faqat
   * yetkazib berish yozuvida bo'ladi, u chop etilgan yorliqqa
   * bog'liq.
   */
  private regionOf(
    fact: QueryRow | undefined,
    anonymous: boolean,
    regions: ReadonlyMap<string, Region>,
  ): { regionCode: string | null; regionName: string | null } {
    if (anonymous || !fact?.region_code) return { regionCode: null, regionName: null };

    const region = regions.get(fact.region_code);
    return {
      regionCode: fact.region_code,
      // Ro'yxatdan chiqarilgan kod ham nomini ko'rsatadi: faqat
      // yangi tanlov cheklanadi.
      // So'rov tili bo'yicha: `REGIONS_DEFAULT` to'rtta tilni
      // saqlaydi, `localize` ni tilsiz chaqirsak har doim `uz`
      // qaytardi va `?lang=ru` da "Samarqand" chiqardi.
      regionName: region ? localize(region.name, currentLang()) || region.code : null,
    };
  }

  private items(
    ordered: readonly RankedRow[],
    facts: ReadonlyMap<string, QueryRow>,
    userId: string,
    scope: LeaderboardScope,
    rules: LeaderboardRules,
    type: LeaderboardType,
    limit: number,
    periodKey: string,
    /** Kod → viloyat (`regions` sozlamasidan), nom ko'rsatish uchun. */
    regions: ReadonlyMap<string, Region>,
  ): LeaderboardItem[] {
    const top = ordered.slice(0, limit);
    const me = ordered.find((row) => row.userId === userId);
    if (me && top.length === limit && !top.some((row) => row.userId === userId)) {
      top[top.length - 1] = me;
    }

    return top.map((row) => {
      const fact = facts.get(row.userId);
      const isMe = row.userId === userId;
      return {
        rank: row.rank as number,
        // Anonim qatorda **haqiqiy id berilmaydi**: do'stlar
        // ro'yxati (`GET /me/friends`) va sharhlar `userId` bilan
        // ismni qaytaradi, ya'ni id qolsa anonimlik bir qo'shilish
        // bilan ochilardi. O'z qatorida haqiqiy id qoladi.
        userId:
          this.anonymous(fact, scope, rules) && !isMe
            ? opaqueId(row.userId, periodKey)
            : row.userId,
        displayName: this.nameFor(row.userId, fact, scope, rules),
        initials: this.initialsFor(row.userId, fact, scope, rules),
        avatarUrl: this.anonymous(fact, scope, rules) ? null : (fact?.avatar_url ?? null),
        // Viloyat anonim qatorda **ko'rsatilmaydi**: avatar bilan
        // bir qoida. Hudud qo'pol (14 qiymat), lekin o'rin bilan
        // birga shaxsni toraytiradi.
        ...this.regionOf(fact, this.anonymous(fact, scope, rules), regions),
        points: row.points,
        subtitle: rowSubtitle(type.rowSubtitleMode, scope, {
          streak: fact?.streak ?? 0,
          books: Number(fact?.books ?? 0),
          minutesYesterday: fact?.minutes_yesterday ?? 0,
        }),
        isMe,
        trend: row.trend,
      };
    });
  }

  /**
   * Ism: `nameFormat` bo'yicha yoki anonim shablon.
   *
   * Anonimlik **faqat global** reytingda: sozlama "global
   * reytingda ishtirok" haqida (§4.2), do'stlar esa bir-birini
   * ism bilan biladi.
   */
  private nameFor(
    userId: string,
    fact: QueryRow | undefined,
    scope: LeaderboardScope,
    rules: LeaderboardRules,
  ): string | LocalizedText {
    if (this.anonymous(fact, scope, rules)) {
      return anonymousName(userId, rules.anonymousNameTemplate);
    }
    return displayName(fact?.full_name ?? null, rules.nameFormat);
  }

  private initialsFor(
    userId: string,
    fact: QueryRow | undefined,
    scope: LeaderboardScope,
    rules: LeaderboardRules,
  ): string {
    if (this.anonymous(fact, scope, rules)) return '';
    return initialsOf(fact?.full_name ?? null);
  }

  private anonymous(
    fact: QueryRow | undefined,
    scope: LeaderboardScope,
    rules: LeaderboardRules,
  ): boolean {
    if (scope !== 'GLOBAL') return false;
    return effectiveVisibility(fact, rules.globalParticipationDefault) === 'ANONYMOUS';
  }

  /**
   * Ro'yxat ustidagi banner; sovrin jadvali bo'lmasa `prizesUrl: null`.
   *
   * Har til **o'z** oy nomini oladi: javob `LocalizedText`, ya'ni
   * ilova tilni o'zi tanlaydi va ruscha matnda o'zbekcha oy nomi
   * turib qolmasligi kerak.
   */
  private async banner(type: LeaderboardType, range: PeriodRange, frozen = false) {
    if (!type.prizeBanner.isEnabled || !type.prizeBanner.text) return null;

    const varsFor = (locale: string) => periodVars(range, locale);
    return {
      eyebrow: type.prizeBanner.eyebrow
        ? renderTemplateByLocale(type.prizeBanner.eyebrow, varsFor)
        : null,
      text: renderTemplateByLocale(type.prizeBanner.text, varsFor),
      // Havola **faqat** shu `scope + period` uchun yoqilgan
      // sovrin jadvali bo'lsa: aks holda ilova bo'sh ekran
      // ochardi (§4.1).
      // Yopilgan davrda havola berilmaydi: `GET /leaderboards/prizes`
      // **joriy** davr jadvalini qaytaradi, ya'ni sentabr
      // reytingidan ochilgan ro'yxat oktabr sovrinlarini
      // ko'rsatardi. Yopilgan davr jadvalining nusxasi g'oliblar
      // bandida qo'shiladi.
      prizesUrl:
        !frozen && (await this.prizes.hasTable(type.scope, type.period))
          ? `/leaderboards/prizes?scope=${type.scope.toLowerCase()}&period=${type.period.toLowerCase()}`
          : null,
    };
  }

  /** Reytingga kirmaydigan foydalanuvchining o'z ochkosi. */
  private async myPoints(userId: string, range: PeriodRange): Promise<number> {
    const rows: { points: string | null }[] = await this.ledger.query(
      `SELECT SUM(amount)::bigint AS points
         FROM acorn_ledger
        WHERE counts_for_leaderboard
          AND user_id = $1::uuid
          AND day_key BETWEEN $2::date AND $3::date`,
      [userId, range.startDay, range.endDay],
    );
    return Math.max(0, Number(rows[0]?.points ?? 0));
  }

  private async rows(
    userId: string | null,
    scope: LeaderboardScope,
    range: PeriodRange,
  ): Promise<QueryRow[]> {
    const candidates = scope === 'FRIENDS' && userId ? await this.friendIds(userId) : null;
    const today: DayKey = toDayKey(new Date());
    // Trend "kecha kun yopilgandagi" holatga nisbatan. O'tmishdagi
    // davr so'ralsa bugungi kun uning ichida emas, shuning uchun
    // chegara davrning **oxirgi kunidan** oldin olinadi — aks holda
    // "oldingi" yig'indi butun davrga teng bo'lib, trend doim
    // `SAME` chiqardi.
    const beforeDay = previousDayKey(today <= range.endDay ? today : range.endDay);

    return this.ledger.query(
      `WITH points AS (
         SELECT user_id,
                SUM(amount)::int AS points,
                COALESCE(SUM(amount) FILTER (WHERE day_key <= $3::date), 0)::int AS points_before,
                MAX(created_at) AS reached_at,
                MAX(created_at) FILTER (WHERE day_key <= $3::date) AS reached_before,
                COUNT(*) FILTER (WHERE code = 'BOOK_FINISHED') AS books
           FROM acorn_ledger
          WHERE counts_for_leaderboard
            AND day_key BETWEEN $1::date AND $2::date
            AND ($4::uuid[] IS NULL OR user_id = ANY($4::uuid[]))
          GROUP BY user_id
       ), minutes AS (
         -- daily_activity.day_key -- varchar(10), ledgerdagisi esa
         -- date. Bir xil parametrni ikkala turda ishlatib bo'lmaydi
         -- (operator does not exist: character varying <= date),
         -- shuning uchun matnli nusxalari alohida beriladi.
         SELECT user_id,
                SUM(valid_minutes)::int AS minutes,
                COALESCE(SUM(valid_minutes) FILTER (WHERE day_key <= $8::text), 0)::int
                  AS minutes_before,
                COALESCE(SUM(valid_minutes) FILTER (WHERE day_key = $8::text), 0)::int
                  AS minutes_yesterday
           FROM daily_activity
          WHERE day_key BETWEEN $6::text AND $7::text
            AND ($4::uuid[] IS NULL OR user_id = ANY($4::uuid[]))
          GROUP BY user_id
       )
       SELECT ids.user_id,
              COALESCE(p.points, 0) AS points,
              COALESCE(p.points_before, 0) AS points_before,
              p.reached_at,
              p.reached_before,
              COALESCE(p.books, 0) AS books,
              COALESCE(m.minutes, 0) AS minutes,
              COALESCE(m.minutes_before, 0) AS minutes_before,
              COALESCE(m.minutes_yesterday, 0) AS minutes_yesterday,
              u."fullName" AS full_name,
              u."avatarUrl" AS avatar_url,
              u.region_code AS region_code,
              u.phone AS phone,
              g.leaderboard_visibility AS visibility,
              g.streak_current AS streak,
              (g.leaderboard_ban_global
                 AND (g.leaderboard_ban_until IS NULL OR g.leaderboard_ban_until >= $5::date))
                AS banned_global,
              (g.leaderboard_ban_friends
                 AND (g.leaderboard_ban_until IS NULL OR g.leaderboard_ban_until >= $5::date))
                AS banned_friends
         FROM (
                -- Do'stlar reytingida **hamma do'st** qatnashadi,
                -- ochko yig'masa ham (#29.2): ilovada alohida
                -- do'stlar ro'yxati yo'q, shuning uchun taklif
                -- qilgan odam do'sti qo'shilganini faqat shu
                -- ro'yxatdan ko'radi. Global reytingda bu
                -- butun users jadvalini qaytarardi, shuning
                -- uchun $4 bo'lmasa nomzodlar bo'sh keladi.
                -- Ikki shoxdan **bittasi** ishlaydi, shuning
                -- uchun UNION ALL: nomzodlar berilganda points
                -- CTE ham shu nomzodlar bilan cheklangan, ya'ni
                -- takror bo'lishi mumkin emas. UNION dedup
                -- qilish uchun points ni ikki marta o'qib
                -- materializatsiya qilardi — global reyting esa
                -- eng issiq so'rov.
                SELECT user_id FROM points WHERE $4::uuid[] IS NULL
                UNION ALL
                SELECT DISTINCT c::uuid FROM unnest(COALESCE($4::uuid[], '{}'::uuid[])) AS c
              ) ids
         JOIN users u ON u.id = ids.user_id AND u.deleted_at IS NULL
         LEFT JOIN points p ON p.user_id = ids.user_id
         LEFT JOIN user_gamification g ON g.user_id = ids.user_id
         LEFT JOIN minutes m ON m.user_id = ids.user_id
        WHERE $4::uuid[] IS NOT NULL OR p.points > 0`,
      [
        range.startDay,
        range.endDay,
        beforeDay,
        candidates,
        today,
        range.startDay,
        range.endDay,
        beforeDay,
      ],
    );
  }

  /** Do'stlar reytingi: do'stlar **va o'zim**. */
  private async friendIds(userId: string): Promise<string[]> {
    const rows: { friend_id: string }[] = await this.friendships.query(
      `SELECT friend_id FROM friendships WHERE user_id = $1::uuid`,
      [userId],
    );
    return [userId, ...rows.map((row) => row.friend_id)];
  }
}

/** Baza qatorini tartiblash uchun sof shaklga o'giradi. */
export function toRankRow(scope: LeaderboardScope, type: LeaderboardType, fallback: Visibility) {
  return (row: QueryRow): RankRow => ({
    userId: row.user_id,
    points: row.points,
    pointsBefore: row.points_before,
    reachedAt: row.reached_at ? Date.parse(row.reached_at) : 0,
    reachedBefore: row.reached_before ? Date.parse(row.reached_before) : 0,
    minutes: row.minutes,
    minutesBefore: row.minutes_before,
    eligible: isEligible(row, scope, type, fallback),
  });
}

/**
 * Ro'yxatga kiradimi.
 *
 * Uchta sabab bilan chiqariladi: admin chetlatgan (§2.4),
 * global reytingda `HIDDEN` tanlagan (Q5 — do'stlar reytingida
 * baribir ko'rinadi) va davrda `minMinutesToAppear` dan kam
 * o'qigan. Uchalasida ham `rank: null`, ochko esa saqlanadi.
 */
function isEligible(
  row: QueryRow,
  scope: LeaderboardScope,
  type: LeaderboardType,
  fallback: Visibility,
): boolean {
  const banned = scope === 'GLOBAL' ? row.banned_global : row.banned_friends;
  if (banned) return false;
  // **Samarali** qiymat: ustun `null` bo'lsa sozlamadagi standart
  // amal qiladi. Oldin bu yer xom ustunga qarardi — admin
  // standartni `HIDDEN` qilsa, tanlov qilmagan foydalanuvchilar
  // ro'yxatdan chiqmas, ustiga-ustak anonim ham hisoblanmay,
  // **to'liq ismi bilan** ko'rinardi: eng qattiq sozlama eng
  // ochiq natijani berardi.
  if (scope === 'GLOBAL' && effectiveVisibility(row, fallback) === 'HIDDEN') return false;
  return row.minutes >= type.minMinutesToAppear;
}

function effectiveVisibility(row: QueryRow | undefined, fallback: Visibility): Visibility {
  return row?.visibility ?? fallback;
}

/**
 * Anonim qator uchun davrga bog'langan soxta id.
 *
 * Shu davr ichida barqaror (ilova ro'yxatni kalit bilan chizadi),
 * lekin boshqa davrda va boshqa manbalardagi `userId` bilan
 * birlashtirib bo'lmaydi.
 */
function opaqueId(userId: string, periodKey: string): string {
  const hex = createHash('sha256').update(`${periodKey}:${userId}`).digest('hex').slice(0, 32);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}

/**
 * Snapshot qatorini ko'rsatish shakliga o'giradi.
 *
 * Davrdagi kitoblar va kechagi daqiqalar saqlanmaydi: ular
 * faqat qator ostidagi izoh uchun kerak va yopilgan davrda
 * "kecha" degan tushuncha yo'q.
 */
function toQueryRow(row: SnapshotRow): QueryRow {
  return {
    user_id: row.user_id,
    points: row.points,
    points_before: row.points,
    reached_at: null,
    reached_before: null,
    books: '0',
    minutes: row.minutes,
    minutes_before: row.minutes,
    minutes_yesterday: 0,
    full_name: row.full_name,
    avatar_url: row.avatar_url,
    region_code: row.region_code,
    phone: null,
    visibility: row.visibility,
    streak: row.streak,
    banned_global: row.banned_global ?? false,
    banned_friends: false,
  };
}
