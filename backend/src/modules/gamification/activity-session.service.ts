import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, LessThan, Repository } from 'typeorm';
import { AccessService } from '@modules/access/access.service';
import { Book } from '@modules/catalog/books/book.entity';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { ReadingProgress } from '@modules/library/reading-progress.entity';
import { User } from '@modules/users/entities/user.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { TimeRange, computeAcceptedSeconds } from './accepted-seconds';
import { REASON_CODES } from './anti-cheat-flags';
import { detectHeartbeatSignals } from './anti-cheat-signals';
import { SessionSignalsService } from './session-signals.service';
import { AcornLedgerService } from './acorn-ledger.service';
import { CelebrationView, CelebrationsService, toCelebrationView } from './celebrations.service';
import { effectiveGoalMinutes } from './goal-state';
import { UserGamification } from './user-gamification.entity';
import { BadgesService } from './badges.service';
import { LevelService } from './level.service';
import { RewardGrantService } from './reward-grant.service';
import { RulesEngineService } from './rules-engine.service';
import { ActivityInterval } from './activity-interval.entity';
import { ActivitySession, SessionClosedBy } from './activity-session.entity';
import { AntiCheatRules } from './anti-cheat';
import { GamificationSettingsService } from './gamification-settings.service';
import { normalizePageTurns, splitByDay } from './activity-time';
import { DailyActivity } from './daily-activity.entity';
import { DayKey, toDayKey } from './day-key';
import {
  CreateActivitySessionDto,
  EndActivitySessionDto,
  HeartbeatDto,
} from './dto/activity-session.dto';
import {
  ActivityBatchDto,
  BatchSessionDto,
  BatchSessionStatus,
  MAX_BATCH_HEARTBEATS,
} from './dto/activity-batch.dto';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Bitta heartbeat qamrab oladigan eng uzun oraliq.
 *
 * Ilova har 30–60 soniyada yuboradi; oflayn navbat ham
 * heartbeat'larni alohida saqlaydi. Ikki soatdan uzun bitta oraliq
 * — yo soat buzuq, yo qo'lda yasalgan so'rov.
 */
const MAX_INTERVAL_MS = 2 * 60 * 60 * 1000;

/**
 * Sessiya qancha vaqtni qamrashi mumkin.
 *
 * 30 kunlik oflayn oynasi (§4.6) bitta sessiyaga ham berilsa,
 * yangi akkaunt bitta sessiya bilan bir oylik tarixni — demak
 * 30 kunlik seriyani va nishonlarni — to'ldirib olardi.
 */
const MAX_SESSION_SPAN_MS = 24 * 60 * 60 * 1000;

/**
 * Oraliq server vaqtidan qancha orqada bo'lishi mumkin.
 *
 * `maxOfflineEventAgeDays` (30 kun) **sessiya ochish** uchun emas:
 * u faqat `POST /activity/sessions/batch` — oflayn navbat uchun,
 * o'z qoidalari bilan (§4.6, hali yozilmagan). Tirik oqimda
 * (`create` + `heartbeat`) ilova tarmoqda, ya'ni oraliq server
 * vaqtiga yaqin bo'lishi shart.
 *
 * Chegara bo'lmasa, har o'tgan kun uchun bitta sessiya ochib
 * 30 kunlik "tarix" yasash mumkin bo'lardi: har kuni kunlik
 * maqsad + 60 faol daqiqa + haqiqiy 30 kunlik seriya, ya'ni ~2100
 * yong'oq 60 ta so'rovda. Yong'oqlar haqiqiy sovrinlarga
 * almashtirilgani uchun bu kosmetik xato emas.
 *
 * 24 soat — oflayn ochilgan kitob uchun ham yetarli zaxira.
 */
const MAX_INTERVAL_AGE_MS = 24 * 60 * 60 * 1000;

/** Kitobga kirish huquqi shuncha vaqtda bir marta qayta tekshiriladi. */
const ACCESS_RECHECK_MS = 5 * 60 * 1000;

/** Jonli oqim yeta olmaydigan orqadagi sessiya — anti-cheat ro'yxatiga tushadi. */
const OFFLINE_BACKFILL_FLAG = 'OFFLINE_BACKFILL';

/** Bitta skanerda yopiladigan sessiyalar soni — uzun qulf bo'lmasin. */
const IDLE_SCAN_BATCH = 200;

export interface TodaySummary {
  dayKey: DayKey;
  minutes: number;
  pages: number;
  goalMinutes: number | null;
  goalReached: boolean;
}

export interface SessionSummary {
  minutes: number;
  pages: number;
  acornsEarned: number;
}

export interface HeartbeatResult {
  acceptedSeconds: number;
  today: TodaySummary;
  session: SessionSummary;
  streak: { current: number };
  /** Shu heartbeat'da berilgan yong'oq. */
  acornsEarned: number;
  acornsTotal: number;
  celebrations: CelebrationView[];
}

/** `commit()` ning qoidalar dvigatelidan olgan natijasi. */
interface CommitRewards {
  acornsEarned: number;
  celebrations: CelebrationView[];
  /**
   * Qoidalar dvigateli ishlagan bo'lsa — uning qiymati, aks holda
   * `null`.
   *
   * `null` muhim: qabul qilingan vaqt bo'lmasa (qoplangan oraliq)
   * dvigatel chaqirilmaydi, va o'sha holda `0` qaytarilsa javob
   * bazadagi haqiqiy seriyani bosib ketardi.
   */
  minutesToday: number | null;
  goalMinutes: number | null;
  goalReached: boolean | null;
  streakCurrent: number | null;
}

interface CommitResult {
  result: { acceptedSeconds: number; countedPages: number };
  rewards: CommitRewards;
}

export interface BatchSessionResult {
  clientSessionId: string;
  status: BatchSessionStatus;
  acceptedSeconds: number;
  /** Mashina kodi (i18n kaliti) — foydalanuvchiga ko'rsatilmaydi. */
  reason?: string;
}

export interface BatchResult {
  results: BatchSessionResult[];
  acornsEarned: number;
  acornsTotal: number;
  celebrations: CelebrationView[];
}

export interface EndResult {
  summary: SessionSummary & { seconds: number };
  today: TodaySummary;
  streak: { current: number };
  celebrations: CelebrationView[];
}

/**
 * O'qish/tinglash sessiyalari (BACKEND_API.md §4).
 *
 * Mas'uliyat chegarasi: bu servis **vaqtni o'lchaydi** — sessiyani
 * ochadi, heartbeat'ni tekshiradi, anti-cheat filtridan o'tkazadi va
 * `daily_activity` ga yozadi. Yong'oq, seriya, nishon va bayramlar
 * — qoidalar dvigatelining ishi (§4.3), u shu yerdan chaqiriladi.
 */
@Injectable()
export class ActivitySessionService {
  private readonly logger = new Logger(ActivitySessionService.name);

  constructor(
    @InjectRepository(ActivitySession)
    private readonly sessions: Repository<ActivitySession>,
    @InjectRepository(DailyActivity)
    private readonly daily: Repository<DailyActivity>,
    @InjectRepository(Book)
    private readonly books: Repository<Book>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(BookEdition)
    private readonly editions: Repository<BookEdition>,
    @InjectRepository(ReadingProgress)
    private readonly progress: Repository<ReadingProgress>,
    private readonly access: AccessService,
    private readonly settings: GamificationSettingsService,
    private readonly rules: RulesEngineService,
    private readonly levels: LevelService,
    private readonly badges: BadgesService,
    private readonly grants: RewardGrantService,
    private readonly ledger: AcornLedgerService,
    private readonly celebrations: CelebrationsService,
    private readonly signals: SessionSignalsService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Sessiya ochadi (`clientSessionId` bo'yicha idempotent).
   *
   * Takroriy so'rov yangi sessiya yaratmaydi — tarmoq uzilib,
   * ilova so'rovni qayta yuborsa ikkita sessiya paydo bo'lib,
   * ikkalasi ham bir vaqtni da'vo qilardi.
   */
  async create(
    userId: string,
    dto: CreateActivitySessionDto,
    maxAgeMs = MAX_INTERVAL_AGE_MS,
  ): Promise<{ sessionId: string; today: TodaySummary }> {
    const rules = await this.settings.getAntiCheat();
    const startedAt = this.parseClientTime(dto.startedAt, rules, 'startedAt');
    if (startedAt.getTime() < Date.now() - maxAgeMs) {
      throw new BadRequestException('gamification.time_too_old');
    }
    await this.assertNotBeforeSignup(userId, startedAt);

    // Kirish tekshiruvi idempotentlik qisqa tutashuvidan **oldin**:
    // teskari tartibda obunasi tugagan odam eski `clientSessionId`
    // ni qayta yuborib tekshiruvni butunlay chetlab o'tardi.
    await this.assertAccess(userId, dto.bookId, dto.format);
    const editionId = await this.resolveEdition(dto);
    const startPercent = await this.resolveStartPercent(userId, dto);

    const existing = await this.findByClientId(userId, dto.clientSessionId);
    if (existing) {
      return { sessionId: existing.id, today: await this.todaySummary(userId) };
    }

    try {
      const session = await this.sessions.save(
        this.sessions.create({
          userId,
          clientSessionId: dto.clientSessionId,
          bookId: dto.bookId,
          editionId,
          format: dto.format,
          deviceId: dto.deviceId ?? null,
          startedAt,
          accessCheckedAt: new Date(),
          startPercent: startPercent,
          endPercent: startPercent,
          flags: [],
        }),
      );
      return { sessionId: session.id, today: await this.todaySummary(userId) };
    } catch (error) {
      // Ilova so'rov javobini kutmay qayta yuborgan bo'lsa, unikal
      // indeks ikkinchisini rad etadi. Bu xato emas — idempotentlik
      // shu yerda yakunlanadi, aks holda klient 500 olardi.
      if (!isUniqueViolation(error)) {
        throw error;
      }
      const raced = await this.findByClientId(userId, dto.clientSessionId);
      if (!raced) {
        throw error;
      }
      return { sessionId: raced.id, today: await this.todaySummary(userId) };
    }
  }

  /**
   * `clientSessionId` bo'yicha mavjud sessiyani topadi.
   *
   * Yopilgan sessiya qaytarilmaydi, `409` beriladi: ilova ilgari
   * ishlatgan `clientSessionId` ni tiklagan bo'lsa (masalan
   * jarayon o'ldirilib, idle skaneri sessiyani yopgan bo'lsa),
   * o'sha o'lik id bilan hech qachon vaqt yozib bo'lmasdi —
   * har heartbeat `409` olardi va ilova sababini bilmasdi.
   * `409` esa shartnomada allaqachon "yangi `clientSessionId`
   * bilan yangi sessiya och" degan ma'noni bildiradi (§4.2).
   */
  private async findByClientId(
    userId: string,
    clientSessionId: string,
  ): Promise<ActivitySession | null> {
    const existing = await this.sessions.findOne({
      where: { userId, clientSessionId },
      select: { id: true, endedAt: true },
    });
    if (existing?.endedAt) {
      throw new ConflictException({
        message: 'gamification.session_ended',
        code: 'SESSION_ENDED',
      });
    }
    return existing;
  }

  /**
   * Heartbeat: oraliqni tekshiradi, qabul qilingan vaqtni yozadi.
   *
   * Rad etish o'rniga **0 soniya** qaytariladigan holatlar (§4.2):
   * rate limit va takroriy `seq`. Ilova V2ReaderEnd oynasini shu
   * javobdan to'ldiradi, shuning uchun navbatdan tashqari
   * heartbeat ham joriy yig'indini olishi kerak.
   */
  async heartbeat(
    userId: string,
    sessionId: string,
    dto: HeartbeatDto,
    maxAgeMs = MAX_INTERVAL_AGE_MS,
  ): Promise<HeartbeatResult> {
    const rules = await this.settings.getAntiCheat();
    const session = await this.findOwnSession(userId, sessionId);
    if (session.endedAt) {
      throw new ConflictException({
        message: 'gamification.session_ended',
        code: 'SESSION_ENDED',
      });
    }

    const sentAt = this.parseClientTime(dto.sentAt, rules, 'sentAt');
    const interval = this.parseInterval(dto, rules, session, sentAt, maxAgeMs);

    if (this.skipReason(session, dto)) {
      // Sessiya tirik — aks holda takroriy `seq` yuborib turgan
      // oflayn navbat paytida idle skaneri uni yopib qo'yardi.
      await this.sessions.update({ id: session.id }, { lastHeartbeatAt: new Date() });
      return this.heartbeatResult(session, 0, [], await this.ledger.balance(userId));
    }

    await this.recheckAccess(session);

    const percent = (session.format === BookFormat.AUDIO ? dto.audio : dto.ebook)?.percent;
    // Heartbeat'dan ko'rinadigan signallar (`moderation.md` §3.7.1):
    // chegara ichida bo'lsa ham kelajakka ketgan qurilma soati va
    // `maxPlaybackRateCounted` dan tez ijro. Ikkisi ham faqat shu
    // so'rovda ma'lum, shuning uchun sessiya yopilishini kutmaydi.
    const signals = detectHeartbeatSignals(
      {
        clockAheadSeconds: Math.floor((sentAt.getTime() - Date.now()) / 1000),
        playbackRate:
          session.format === BookFormat.AUDIO ? (dto.audio?.playbackRate ?? null) : null,
      },
      rules,
    );
    const { result, rewards } = await this.commit(session, dto, interval, rules, percent, signals);

    return this.heartbeatResult(
      session,
      result.acceptedSeconds,
      rewards.celebrations,
      await this.ledger.balance(userId),
      rewards,
    );
  }

  /**
   * Heartbeat javobi (§4.2).
   *
   * Bugungi ko'rsatkichlar qoidalar dvigatelidan olinadi; u
   * ishlamagan bo'lsa (takroriy `seq`) bazadan o'qiladi.
   */
  private async heartbeatResult(
    session: ActivitySession,
    acceptedSeconds: number,
    celebrations: CelebrationView[],
    acornsTotal: number,
    rewards?: CommitRewards,
  ): Promise<HeartbeatResult> {
    // Dvigatel ishlamagan bo'lsa (takroriy `seq`, qoplangan
    // oraliq) ko'rsatkichlar bazadan o'qiladi — ilova V2ReaderEnd
    // oynasini shu javobdan to'ldiradi, ya'ni nol ko'rsatib
    // bo'lmaydi.
    const today =
      rewards?.minutesToday !== null && rewards !== undefined
        ? {
            dayKey: toDayKey(new Date()),
            minutes: rewards.minutesToday as number,
            pages: (await this.todaySummary(session.userId)).pages,
            goalMinutes: rewards.goalMinutes,
            goalReached: rewards.goalReached ?? false,
          }
        : await this.todaySummary(session.userId);

    return {
      acceptedSeconds,
      today,
      session: this.sessionSummary(session),
      streak: {
        current: rewards?.streakCurrent ?? (await this.streakCurrent(session.userId)),
      },
      acornsEarned: rewards?.acornsEarned ?? 0,
      acornsTotal,
      celebrations,
    };
  }

  private async streakCurrent(userId: string): Promise<number> {
    const state = await this.dataSource
      .getRepository(UserGamification)
      .findOne({ where: { userId }, select: { userId: true, streakCurrent: true } });
    return state?.streakCurrent ?? 0;
  }

  /**
   * Sessiya davomida kirish huquqi yo'qolmaganini tekshiradi.
   *
   * `create` dagi bir martalik tekshiruv yetarli emas: obuna
   * sessiya ochilgandan keyin tugaydi, sessiya esa heartbeat
   * kelib turgani uchun idle timeout'ga ham tushmaydi. Ya'ni
   * obunasi tugagan odam skript bilan cheksiz vaqt yig'a olardi.
   *
   * Har heartbeat'da tekshirish qimmat, shuning uchun sessiya
   * qatorida oxirgi tekshiruv vaqti saqlanadi va tekshiruv
   * `ACCESS_RECHECK_MS` da bir marta takrorlanadi. Vaqtni
   * sessiya qatorida saqlash xotiradagi keshdan afzal: qayta
   * ishga tushirishda yo'qolmaydi va cheksiz o'smaydi.
   */
  private async recheckAccess(session: ActivitySession): Promise<void> {
    const checkedAt = session.accessCheckedAt?.getTime() ?? 0;
    if (Date.now() - checkedAt < ACCESS_RECHECK_MS) {
      return;
    }

    try {
      await this.assertAccess(session.userId, session.bookId, session.format);
    } catch (error) {
      // Kirish yo'qolgan — sessiya shu yerda yopiladi, aks holda
      // ilova yana va yana heartbeat yuborib turardi.
      await this.sessions.update(
        { id: session.id, endedAt: IsNull() },
        {
          endedAt: session.lastHeartbeatAt ?? session.startedAt,
          closedBy: SessionClosedBy.ACCESS_LOST,
        },
      );
      throw error;
    }

    const now = new Date();
    await this.sessions.update({ id: session.id }, { accessCheckedAt: now });
    session.accessCheckedAt = now;
  }

  /** Sessiya hodisasi akkaunt yaratilishidan oldin bo'lishi mumkin emas. */
  private async assertNotBeforeSignup(userId: string, startedAt: Date): Promise<void> {
    const user = await this.users.findOne({
      where: { id: userId },
      select: { id: true, createdAt: true },
    });
    if (user && startedAt.getTime() < user.createdAt.getTime()) {
      throw new BadRequestException('gamification.time_too_old');
    }
  }

  /** Sessiyani yopadi (`end` kech kelsa ham idempotent). */
  async end(userId: string, sessionId: string, dto: EndActivitySessionDto): Promise<EndResult> {
    const session = await this.findOwnSession(userId, sessionId);
    const rules = await this.settings.getAntiCheat();

    if (!session.endedAt) {
      const endedAt = this.parseClientTime(dto.endedAt, rules, 'endedAt');
      // `endedAt: IsNull()` — oddiy `null` SQL'da `= NULL` ga
      // aylanadi va hech qachon rost bo'lmaydi, ya'ni yangilanish
      // jimgina 0 qator tegizardi.
      await this.sessions.update(
        { id: session.id, endedAt: IsNull() },
        {
          endedAt: endedAt < session.startedAt ? session.startedAt : endedAt,
          closedBy: SessionClosedBy.CLIENT,
          endPercent: dto.endPosition?.percent ?? session.endPercent,
        },
      );
      session.endedAt = endedAt;
      session.endPercent = dto.endPosition?.percent ?? session.endPercent;
    }

    // Yakuniy qoidalar: ilova aytgan boblar **tekshiriladi** (§4.3,
    // qoplamaga yetmagani yong'oq bermaydi) va kitob tugatish
    // oxirgi pozitsiya bo'yicha baholanadi — oxirgi heartbeat'dan
    // keyin o'qilgan qism ham hisobga olinsin.
    const hinted = dto.chaptersCompleted ?? [];
    const final = await this.finalizeSession({
      id: session.id,
      userId,
      bookId: session.bookId,
      editionId: session.editionId,
      format: session.format,
      endPercent: session.endPercent,
      extraChapters: hinted,
    });
    if (final.acorns > 0) {
      // SQL tomonida oshiriladi: xotiradagi qiymatdan yozish
      // parallel kelgan heartbeat qo'shgan yong'oqni yo'qotardi
      // va sessiya hisobchisi ledgerdan ajralib qolardi.
      await this.dataSource.query(
        `UPDATE activity_sessions SET acorns_earned = acorns_earned + $2::int, updated_at = now()
          WHERE id = $1::uuid`,
        [session.id, final.acorns],
      );
      session.acornsEarned += final.acorns;
    }

    return {
      summary: { ...this.sessionSummary(session), seconds: session.acceptedSeconds },
      today: await this.todaySummary(userId),
      streak: { current: await this.streakCurrent(userId) },
      // `end` yangi hodisa yaratmaydi — ko'rsatilmaganlari
      // (masalan heartbeat javobi yo'qolgan bo'lsa) qaytariladi.
      celebrations: await this.celebrations.pending(userId),
    };
  }

  /**
   * Oflayn navbatni qayta o'ynaydi (BACKEND_API.md §4.6).
   *
   * Ilova tarmoqsiz paytda sessiya, heartbeat va `end` ni lokal
   * navbatda saqlaydi va ulangach shu yerga yuboradi. Qayta
   * o'ynash jonli oqimning **aynan o'zi**: `create` → `heartbeat`
   * → `end`, ya'ni anti-cheat, qoplash va idempotentlik qoidalari
   * takrorlanmaydi. Yagona farq — oraliq server vaqtidan
   * `maxOfflineBackfillDays` gacha orqada bo'lishi mumkin
   * (jonli oqimda 24 soat).
   *
   * **Nega 30 kun emas.** `maxOfflineEventAgeDays` (30) —
   * qurilma soatining aqlliligi chegarasi, iqtisodiy chegara
   * emas. Kunlik chegaralar kun kaliti bo'yicha hisoblanadi,
   * ya'ni har orqadagi kun to'liq yangi `ACTIVE_MINUTE` va
   * `DAILY_GOAL` chegarasini oladi: 30 kunlik zaxira bitta
   * so'rovda ~2000 yong'oq va 30 kunlik seriya yasab berardi
   * (yong'oqlar haqiqiy sovrinlarga almashtiriladi). Shuning
   * uchun zaxira oynasi alohida va qattiqroq sozlama bilan
   * (`maxOfflineBackfillDays`, standart 3 kun) chegaralanadi —
   * seriya oynasi (`lateEventStreakWindowHours`, 72 soat) bilan
   * bir xil raqam.
   *
   * Nega bitta sessiyaning xatosi butun so'rovni yiqitmaydi:
   * navbat **ilovada** turadi va javobga qarab tozalanadi. Bitta
   * eskirgan yoki obunasi tugagan kitob sessiyasi 400 qaytarsa,
   * ilova navbatni hech qachon bo'shata olmay, har ulanishda
   * o'shani qayta yuborib turardi. Shuning uchun har sessiya
   * alohida natija oladi.
   *
   * Seriyaga ta'siri (§4.6): kechikkan kun `lateEventStreakWindowHours`
   * ichida bo'lsa seriya qayta hisoblanadi va sarflangan
   * muzlatgich qaytariladi; undan eski bo'lsa faqat statistika va
   * yong'oq yoziladi.
   */
  async batch(userId: string, dto: ActivityBatchDto): Promise<BatchResult> {
    const total = dto.sessions.reduce((sum, item) => sum + item.heartbeats.length, 0);
    if (total > MAX_BATCH_HEARTBEATS) {
      throw new BadRequestException('gamification.batch_too_large');
    }

    const rules = await this.settings.getAntiCheat();
    const maxAgeMs = rules.maxOfflineBackfillDays * DAY_MS;
    const results: BatchSessionResult[] = [];
    const celebrations = new Map<string, CelebrationView>();
    // Yong'oq **balans farqi** bilan hisoblanadi: heartbeat
    // javoblarini qo'shish `end` bergan `BOOK_FINISHED` va
    // `CHAPTER_FINISHED` ni tashlab ketardi, ya'ni ilovadagi
    // "+N yong'oq" balans o'zgarishiga mos kelmasdi.
    const before = await this.ledger.balance(userId);

    // Vaqt tartibida: navbat yig'ilish tartibini kafolatlamaydi,
    // kun yopish esa tartibga sezgir. Keyingi kun oldin kelsa,
    // `settleDays` oradagi kunni ma'lumot yozilmasdan oldin
    // "o'tkazib yuborilgan" deb yopib qo'yardi va seriya
    // uzilardi — aynan oflayn foydalanuvchining zarariga.
    //
    // Taqqoslash `Date.parse` bilan: ISO satrlar har xil
    // ofsetda kelishi mumkin (`+05:00` va `Z`), ya'ni
    // leksikografik tartib noto'g'ri bo'lardi.
    const ordered = [...dto.sessions].sort((a, b) => startedAtMs(a) - startedAtMs(b));
    for (const entry of ordered) {
      results.push(await this.replaySession(userId, entry, maxAgeMs, celebrations));
    }

    const after = await this.ledger.balance(userId);
    return {
      results,
      acornsEarned: Math.max(0, after - before),
      acornsTotal: after,
      celebrations: [...celebrations.values()],
    };
  }

  /**
   * Navbatdagi bitta sessiyani qayta o'ynaydi.
   *
   * Heartbeat'lar `seq` bo'yicha tartiblanadi: navbat yig'ilish
   * tartibini kafolatlamaydi, qoplash qoidasi esa tartibga
   * sezgir emas, lekin `lastSeq` filtri (`DUPLICATE_SEQ`)
   * sezgir — teskari tartibda kelgan heartbeat'lar jimgina
   * tashlab yuborilardi.
   */
  private async replaySession(
    userId: string,
    entry: BatchSessionDto,
    maxAgeMs: number,
    celebrations: Map<string, CelebrationView>,
  ): Promise<BatchSessionResult> {
    const result: BatchSessionResult = {
      clientSessionId: entry.clientSessionId,
      status: BatchSessionStatus.ACCEPTED,
      acceptedSeconds: 0,
    };

    let sessionId: string;
    try {
      ({ sessionId } = await this.create(userId, entry, maxAgeMs));
    } catch (error) {
      // Yopilgan sessiya — navbat qayta yuborilgan. Bu oflayn
      // oqimning **odatiy** holi: javob yo'qolsa ilova o'sha
      // navbatni yana jo'natadi. `REJECTED` desak, ilova
      // ma'lumot yo'qoldi deb hisoblardi; vaqt esa birinchi
      // safar allaqachon yozilgan (§4.2 idempotentligi).
      if (reasonOf(error) === 'gamification.session_ended') {
        return { ...result, status: BatchSessionStatus.DUPLICATE, reason: reasonOf(error) };
      }
      return this.failed(result, error);
    }

    await this.flagBackfill(sessionId, entry);

    const beats = [...entry.heartbeats].sort((a, b) => a.seq - b.seq);
    for (const beat of beats) {
      try {
        const applied = await this.heartbeat(userId, sessionId, beat, maxAgeMs);
        result.acceptedSeconds += applied.acceptedSeconds;
        this.collect(celebrations, applied.celebrations);
      } catch (error) {
        this.markPartial(result, error);
      }
    }

    const end = entry.end ?? (entry.endedAt ? { endedAt: entry.endedAt } : null);
    if (end) {
      try {
        const closed = await this.end(userId, sessionId, end);
        this.collect(celebrations, closed.celebrations);
      } catch (error) {
        this.markPartial(result, error);
      }
    }
    return result;
  }

  /**
   * Jonli oqim yeta olmaydigan darajada orqadagi sessiyani
   * belgilaydi.
   *
   * `maxOfflineBackfillDays` zaxira oynasini qisqartirdi, lekin
   * uni butunlay yopib bo'lmaydi — haqiqiy oflayn o'qish bor.
   * Qolgan oyna ichidagi yozuvlar operator uchun **ko'rinadigan**
   * bo'lishi kerak: anti-cheat ro'yxati (`GET /admin/activity/
   * sessions`) shu bayroq bo'yicha filtrlaydi va shubhali
   * sessiyani `revokeSession` bilan butunlay qaytarib oladi.
   */
  private async flagBackfill(sessionId: string, entry: BatchSessionDto): Promise<void> {
    const startedAt = Date.parse(entry.startedAt);
    if (Number.isNaN(startedAt) || startedAt >= Date.now() - MAX_INTERVAL_AGE_MS) {
      return;
    }
    // Bitta joyda: bayroq qo'shish va navbatni ochish qoidasi
    // (`SessionSignalsService.append`) — `OFFLINE_BACKFILL` signal
    // bo'lgani uchun navbat ochiladi.
    await this.signals.append(sessionId, [OFFLINE_BACKFILL_FLAG]);
  }

  /**
   * Sessiya ochilmadi.
   *
   * Sabab **mijozda** bo'lsa (`4xx` — eskirgan vaqt, yo'q kitob,
   * kirish huquqi yo'q) `REJECTED`: bu ma'lumot hech qachon
   * qabul qilinmaydi, navbatdan o'chirilsin. Sabab **serverda**
   * bo'lsa (baza uzildi, kutilmagan xato) `RETRY`: ma'lumot
   * yaroqli, ilova uni saqlab qolib keyinroq yuborsin — aks
   * holda bir daqiqalik nosozlik foydalanuvchining oflayn
   * o'qigan vaqtini butunlay yo'q qilardi.
   */
  private failed(result: BatchSessionResult, error: unknown): BatchSessionResult {
    const reason = reasonOf(error);
    const retryable = isRetryable(error);
    this.logger[retryable ? 'error' : 'warn'](
      `Oflayn sessiya ${retryable ? 'qayta urinishga qoldirildi' : 'rad etildi'} ` +
        `(${result.clientSessionId}): ${reason}`,
      retryable ? (error as Error) : undefined,
    );
    return {
      ...result,
      status: retryable ? BatchSessionStatus.RETRY : BatchSessionStatus.REJECTED,
      reason,
    };
  }

  /**
   * Sessiya ochildi, lekin qismi o'tmadi — birinchi sabab saqlanadi.
   *
   * Server nosozligi bo'lsa `RETRY`: qabul qilingan vaqt
   * idempotent, ya'ni qayta yuborish ikkinchi marta
   * hisoblanmaydi, yo'qolgan qismi esa tiklanadi.
   */
  private markPartial(result: BatchSessionResult, error: unknown): void {
    if (isRetryable(error)) {
      result.status = BatchSessionStatus.RETRY;
      result.reason = reasonOf(error);
      return;
    }
    if (result.status === BatchSessionStatus.ACCEPTED) {
      result.status = BatchSessionStatus.PARTIAL;
      result.reason = reasonOf(error);
    }
  }

  /** Bayramlar `id` bo'yicha birlashtiriladi — ilova ularni bir marta ko'rsatadi. */
  private collect(into: Map<string, CelebrationView>, items: readonly CelebrationView[]): void {
    for (const item of items) {
      into.set(item.id, item);
    }
  }

  /**
   * `end` kelmagan sessiyalarni yopadi (§4.2).
   *
   * Ilova `end` ni ishonchli yubora olmaydi: surib o'chirishda
   * jarayon darhol to'xtaydi. Shuning uchun oxirgi heartbeat'dan
   * `sessionIdleTimeoutSec` o'tgan sessiyalar server tomonidan
   * yopiladi; `endedAt` — oxirgi heartbeat vaqti, chunki undan
   * keyingi vaqt haqida hech qanday dalil yo'q.
   */
  async closeIdleSessions(): Promise<number> {
    const rules = await this.settings.getAntiCheat();
    const threshold = new Date(Date.now() - rules.sessionIdleTimeoutSec * 1000);

    const stale = await this.sessions.find({
      where: [
        { endedAt: IsNull(), lastHeartbeatAt: LessThan(threshold) },
        // Heartbeat umuman kelmagan sessiya ham osilib qolmasin.
        { endedAt: IsNull(), lastHeartbeatAt: IsNull(), startedAt: LessThan(threshold) },
      ],
      select: {
        id: true,
        userId: true,
        bookId: true,
        editionId: true,
        format: true,
        endPercent: true,
        startedAt: true,
        lastHeartbeatAt: true,
      },
      take: IDLE_SCAN_BATCH,
    });
    if (!stale.length) {
      return 0;
    }

    for (const row of stale) {
      const updated = await this.sessions.update(
        { id: row.id, endedAt: IsNull() },
        { endedAt: row.lastHeartbeatAt ?? row.startedAt, closedBy: SessionClosedBy.TIMEOUT },
      );
      // Yakuniy qoidalar faqat **biz** yopgan sessiya uchun: ayni
      // paytda `end` kelgan bo'lsa, u o'zi bajargan.
      if (updated.affected) {
        await this.finalizeSession(row);
      }
    }
    this.logger.log(`Idle sessiya yopildi: ${stale.length}`);
    return stale.length;
  }

  /**
   * Timeout bilan yopilgan sessiyaning yakuniy qoidalari (§4.2).
   *
   * Ilova `end` ni ishonchli yubora olmaydi (surib o'chirishda
   * jarayon darhol to'xtaydi), shuning uchun bob tugatish shu
   * yerda ham tekshiriladi — aks holda sessiyasini "to'g'ri"
   * yopa olmagan foydalanuvchi tugatgan bobi uchun hech narsa
   * olmasdi. Nomzodlar — o'sha sessiyada uchragan boblar.
   */
  private async finalizeSession(session: {
    id: string;
    userId: string;
    bookId: string;
    editionId: string | null;
    format: BookFormat;
    endPercent: number | null;
    /** Ilova `end` da aytgan boblar — faqat nomzod sifatida. */
    extraChapters?: readonly number[];
  }): Promise<{ acorns: number; celebrations: CelebrationView[] }> {
    const empty = { acorns: 0, celebrations: [] as CelebrationView[] };

    // Anti-cheat signallari (`moderation.md` §3.7.1) — sessiya
    // yopilgandan keyin, tranzaksiyadan **tashqarida**: bayroq
    // yozish yong'oq hisobini to'xtatib qo'ymasligi kerak va
    // signal qoidalari kun/qurilma bo'yicha yig'ma so'rov qiladi.
    // Ikkala yopilish yo'li (`end` va `closeIdleSessions`) shu
    // metoddan o'tadi, ya'ni chaqiruv joyi bitta.
    await this.signals.evaluate(session.id);

    try {
      return await this.dataSource.transaction(async (em) => {
        await em.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [session.userId]);
        const dayKey = toDayKey(new Date());
        let acorns = 0;

        if (session.editionId) {
          const rows: Array<{ chapter_index: number }> = await em.query(
            `SELECT DISTINCT chapter_index FROM activity_intervals
              WHERE session_id = $1::uuid AND chapter_index IS NOT NULL`,
            [session.id],
          );
          const candidates = [
            ...new Set([
              ...rows.map((row) => Number(row.chapter_index)),
              ...(session.extraChapters ?? []),
            ]),
          ];
          if (candidates.length) {
            acorns += await this.rules.awardChapters(em, {
              userId: session.userId,
              sessionId: session.id,
              editionId: session.editionId,
              format: session.format,
              dayKey,
              candidates,
            });
          }
        }

        // Kitob tugatish ham shu yerda: oxirgi heartbeat 93% da
        // bo'lib, foydalanuvchi qolgan qismini bir daqiqada
        // o'qib reader'ni yopsa, mukofot faqat `end`/timeout
        // orqali yetib keladi.
        const celebrations: CelebrationView[] = [];
        if (session.endPercent !== null) {
          const book = await this.rules.awardBookFinished(em, {
            userId: session.userId,
            sessionId: session.id,
            bookId: session.bookId,
            format: session.format,
            dayKey,
            currentPercent: Number(session.endPercent),
          });
          acorns += book.acorns;
          celebrations.push(...book.celebrations);
        }
        // Faqat yong'oq berilgan bo'lsa: aks holda idle skaner
        // hech narsa o'qimagan odamga gamifikatsiya qatorini
        // (va eslatma push'larini) yoqib qo'yardi.
        if (acorns > 0) {
          celebrations.push(...(await this.badges.unlock(em, session.userId, dayKey)));
          celebrations.push(...(await this.levels.checkLevelUp(em, session.userId)));
          celebrations.push(...(await this.grants.grantEarned(em, session.userId, dayKey)));
        }
        return { acorns, celebrations };
      });
    } catch (error) {
      // Bitta sessiyaning yakunlashi yiqilsa skaner to'xtamaydi:
      // qolgan sessiyalar baribir yopilishi kerak.
      this.logger.error(`Sessiya ${session.id} yakunlanmadi.`, error as Error);
      return empty;
    }
  }

  /** Kunlik yig'indi (hali yozuv bo'lmasa — nollar). */
  async todaySummary(userId: string, dayKey = toDayKey(new Date())): Promise<TodaySummary> {
    const row = await this.daily.findOne({ where: { userId, dayKey } });
    return {
      dayKey,
      minutes: row?.validMinutes ?? 0,
      pages: row?.pages ?? 0,
      // Surat kunning birinchi faolligida muzlatiladi, ya'ni
      // `POST /activity/sessions` javobida u hali **yo'q**.
      // Ilgari bu yerda `null` qaytardi va ilova sessiya
      // boshlanishida maqsadni ko'rsata olmasdi, heartbeat'da esa
      // allaqachon `20` kelardi (mobil feedback #15). Surat yo'q
      // bo'lsa bugungi amaldagi maqsad beriladi — kun yopilganda
      // aynan shu qiymat suratga tushadi.
      goalMinutes: row?.goalMinutesSnapshot ?? (await this.effectiveGoal(userId, dayKey)),
      goalReached: row?.goalMet ?? false,
    };
  }

  /**
   * Surati yo'q kun uchun amaldagi maqsad.
   *
   * **Faqat bugun** uchun: o'tgan kunning maqsadi qiymat
   * suratidan boshqa joyda saqlanmaydi, shuning uchun uni taxmin
   * qilish o'rniga `null` qaytariladi (aks holda eski kun bugungi
   * maqsad bilan baholangan bo'lib ko'rinardi).
   *
   * Holat **yaratilmaydi** (`ensure` emas): bu o'qish yo'li, va
   * `POST /activity/sessions` har chaqiruvda `user_gamification`
   * ga yozib o'tishi kerak emas — qator baribir birinchi faollikda
   * qoidalar dvigateli tomonidan yaratiladi.
   */
  private async effectiveGoal(userId: string, dayKey: DayKey): Promise<number | null> {
    if (dayKey !== toDayKey(new Date())) {
      return null;
    }
    const [state, rules] = await Promise.all([
      // `dataSource.getRepository` — shu fayldagi mavjud naqsh
      // (`UserGamification` qatori modul chegarasidan tashqarida).
      this.dataSource.getRepository(UserGamification).findOne({ where: { userId } }),
      this.settings.getGoal(),
    ]);
    // Qator hali yo'q bo'lsa — sozlamadagi standart variant
    // (`effectiveGoalMinutes` bo'sh holatda shuni qaytaradi).
    return effectiveGoalMinutes(
      state ?? { goalMinutes: null, pendingGoalMinutes: null, pendingGoalFrom: null },
      rules,
      dayKey,
    );
  }

  // ───────────────────────── ichki yordamchilar ─────────────────────

  private sessionSummary(session: ActivitySession): SessionSummary {
    return {
      minutes: Math.floor(session.acceptedSeconds / 60),
      pages: session.pagesValid,
      acornsEarned: session.acornsEarned,
    };
  }

  /**
   * Heartbeat hisobga olinmaydigan sabab (bo'lsa).
   *
   * Faqat takroriy `seq` — bu §4.5 talab qiladigan idempotentlik.
   * Xato emas: ilova javobdagi yig'indini oladi va ishlashda
   * davom etadi.
   *
   * §4.4 dagi "1/20 s" rate limit **hisobga ta'sir qilmaydi**.
   * U oraliqni tashlab yuborish uchun ishlatilsa, V2ReaderEnd
   * oynasidan oldingi navbatdan tashqari heartbeat'dagi oxirgi
   * 15–20 soniya har sessiyada yo'qolardi (ilova yopilgandan
   * keyin keyingi heartbeat kelmaydi). Takroriy vaqtdan himoya
   * endi tuzilmaviy: oraliqlar `activity_intervals` bo'yicha
   * qulf ostida qoplanadi, ya'ni tez-tez yuborish hech narsa
   * bermaydi. So'rov chastotasini global `ThrottlerGuard` ushlaydi.
   */
  private skipReason(session: ActivitySession, dto: HeartbeatDto): string | null {
    return dto.seq <= session.lastSeq ? 'DUPLICATE_SEQ' : null;
  }

  private async findOwnSession(userId: string, sessionId: string): Promise<ActivitySession> {
    const session = await this.sessions.findOne({ where: { id: sessionId, userId } });
    if (!session) {
      throw new NotFoundException('gamification.session_not_found');
    }
    return session;
  }

  /**
   * Sessiya boshidagi foiz — Q18 uchun "qayerdan boshladi" o'lchovi.
   *
   * Saqlangan progress **ustun**: mijoz qiymati faqat undan katta
   * bo'lsa olinadi. Teskari tartibda `startPosition: { percent: 0 }`
   * yuborish v2 dan oldin kitobni tugatgan odamga "kitob tugatildi"
   * mukofotini ochib berardi — ya'ni Q18 qarori ham, uni
   * ta'minlaydigan migratsiya ham mijoz nazoratida qolardi.
   *
   * Ikkala format birga olinadi: tugatish kitob bo'yicha bir marta
   * hisoblanadi, demak audioda tugatgan odam e-kitob sessiyasida
   * "noldan boshladim" deya olmaydi.
   */
  private async resolveStartPercent(
    userId: string,
    dto: CreateActivitySessionDto,
  ): Promise<number | null> {
    const stored = await this.progress.find({
      where: { userId, bookId: dto.bookId },
      select: { id: true, percent: true },
    });
    const best = stored.reduce((max, row) => Math.max(max, row.percent), -1);
    const client = dto.startPosition?.percent;

    if (best < 0) {
      return client ?? null;
    }
    return Math.max(best, client ?? 0);
  }

  /**
   * Sessiyaning nashrini aniqlaydi.
   *
   * Ilova `editionId` yubormasa, server uni `(bookId, format)`
   * bo'yicha o'zi topadi: bob tugatish qoidasi nashrga bog'langan,
   * `null` bo'lsa u umuman ishlamasdi.
   *
   * Ilova yuborgan `editionId` **tekshiriladi**: aks holda boshqa
   * kitobning nashriga vaqt yozib, o'sha kitobning boblarini
   * "tugatgan" qilib ko'rsatish mumkin bo'lardi.
   */
  private async resolveEdition(dto: CreateActivitySessionDto): Promise<string | null> {
    const edition = await this.editions.findOne({
      where: { bookId: dto.bookId, format: dto.format },
      select: { id: true },
    });

    if (dto.editionId && dto.editionId !== edition?.id) {
      // Rad etilmaydi: server qiymatni baribir **ishlatmaydi**,
      // o'zi `(bookId, format)` bo'yicha topadi. Xato tashlash
      // esa yangi nosozlik yo'li ochardi — ilovadagi katalog keshi
      // eskirsa yoki admin nashrni qayta yaratsa, o'sha kitob
      // uchun sessiya umuman ochilmay qolardi.
      this.logger.warn(
        `Mos kelmagan editionId e'tiborsiz qoldirildi: ${dto.editionId} (server: ${edition?.id}).`,
      );
    }
    return edition?.id ?? null;
  }

  /** Preview va ruxsatsiz kitob sessiyasi hisoblanmaydi (§4.4, Q16). */
  private async assertAccess(userId: string, bookId: string, format: BookFormat): Promise<void> {
    const book = await this.books.findOne({ where: { id: bookId } });
    if (!book) {
      throw new NotFoundException('license.book_not_found');
    }
    const access = await this.access.resolveAccess(userId, book, format);
    if (!access.allowed) {
      throw new ForbiddenException('license.access_denied');
    }
  }

  /**
   * Mijoz vaqtini tekshiradi (§4.4).
   *
   * Kelajakdagi va juda eski vaqt **rad etiladi**: ularni jimgina
   * hozirgi vaqtga surish soati oldinga qo'yilgan qurilmaga
   * cheksiz "kelajak" kunlarini ochib berardi.
   */
  private parseClientTime(value: string, rules: AntiCheatRules, field: string): Date {
    const time = new Date(value);
    if (Number.isNaN(time.getTime())) {
      throw new BadRequestException(`gamification.invalid_time`);
    }

    const now = Date.now();
    if (time.getTime() > now + rules.maxClientClockSkewMin * MINUTE_MS) {
      this.logger.warn(`${field} kelajakda: ${value}`);
      throw new BadRequestException('gamification.time_in_future');
    }
    if (time.getTime() < now - rules.maxOfflineEventAgeDays * DAY_MS) {
      throw new BadRequestException('gamification.time_too_old');
    }
    return time;
  }

  /**
   * Oraliqni tekshiradi va **sessiyaga bog'laydi**.
   *
   * Mutlaq oyna (30 kun) yolg'iz yetarli emas: unga tayangan holda
   * bitta yangi sessiya bilan butun oylik tarixni "o'qilgan" qilib
   * to'ldirish mumkin bo'lardi — ya'ni ro'yxatdan o'tgan zahoti
   * 30 kunlik seriya va nishonlar. Shuning uchun oraliq sessiyaning
   * o'z umri ichida bo'lishi shart. Oflayn navbat ham o'zini
   * yaratgan sessiyani qayta o'ynatadi, demak bu cheklov haqiqiy
   * oflayn oqimni buzmaydi.
   */
  private parseInterval(
    dto: HeartbeatDto,
    rules: AntiCheatRules,
    session: ActivitySession,
    sentAt: Date,
    maxAgeMs: number,
  ): TimeRange {
    const from = this.parseClientTime(dto.interval.from, rules, 'interval.from').getTime();
    const to = this.parseClientTime(dto.interval.to, rules, 'interval.to').getTime();
    if (to <= from) {
      throw new BadRequestException('gamification.invalid_interval');
    }
    if (to - from > MAX_INTERVAL_MS) {
      throw new BadRequestException('gamification.interval_too_long');
    }

    // Qurilma soati va tarmoq kechikishi uchun kichik bag'rikenglik.
    const grace = 2 * rules.heartbeatIntervalSec * 1000;
    const started = session.startedAt.getTime();
    if (from < started - grace || to > sentAt.getTime() + grace) {
      throw new BadRequestException('gamification.interval_outside_session');
    }
    // Server vaqtiga nisbatan ham: `session.startedAt` mijoz
    // bergan qiymat, ya'ni unga bog'lash yolg'izligida o'tgan
    // kunlarni "o'qilgan" qilib to'ldirishga to'sqinlik qilmaydi.
    if (to < Date.now() - maxAgeMs) {
      throw new BadRequestException('gamification.time_too_old');
    }
    if (to - started > MAX_SESSION_SPAN_MS) {
      throw new BadRequestException('gamification.interval_too_long');
    }
    return { from, to };
  }

  /** Shu oraliq bilan kesishgan, allaqachon hisoblangan vaqtlar. */
  private async coveredRanges(
    em: EntityManager,
    userId: string,
    interval: TimeRange,
  ): Promise<TimeRange[]> {
    const rows = await em
      .createQueryBuilder(ActivityInterval, 'i')
      .select(['i.fromAt AS "fromAt"', 'i.toAt AS "toAt"'])
      .where('i.user_id = :userId', { userId })
      .andWhere('i.from_at < :to', { to: new Date(interval.to) })
      .andWhere('i.to_at > :from', { from: new Date(interval.from) })
      .getRawMany<{ fromAt: Date; toAt: Date }>();

    return rows.map((row) => ({ from: row.fromAt.getTime(), to: row.toAt.getTime() }));
  }

  /**
   * Oraliqni hisoblaydi va bazaga yozadi — hammasi bitta
   * tranzaksiyada, foydalanuvchi bo'yicha qulf ostida (§4.3).
   *
   * Qulf shart: "qoplangan oraliq ikkinchi marta sanalmaydi"
   * qoidasi o'qib-keyin-yozishga tayanadi. Qulfsiz holda bir xil
   * oraliqli 20 ta heartbeat'ni bir vaqtda yuborgan odam
   * yigirmatasida ham "qoplanmagan" javobini olib, bir soatni
   * yigirma soatga aylantirardi. `pg_advisory_xact_lock` tranzaksiya
   * tugashi bilan o'zi bo'shaydi va faqat shu foydalanuvchini
   * navbatga qo'yadi.
   *
   * Sessiya hisobchilari SQL tomonida (`ustun + :delta`) oshiriladi:
   * xotiradagi eski qiymatdan hisoblash parallel heartbeat'larda
   * o'sishni yo'qotardi.
   */
  private async commit(
    session: ActivitySession,
    dto: HeartbeatDto,
    interval: TimeRange,
    rules: AntiCheatRules,
    percent?: number,
    signals: readonly string[] = [],
  ): Promise<CommitResult> {
    const rawSeconds = Math.floor((interval.to - interval.from) / 1000);
    const today = toDayKey(new Date());

    return this.dataSource.transaction(async (em) => {
      const rewards: CommitRewards = {
        acornsEarned: 0,
        celebrations: [],
        minutesToday: null,
        goalMinutes: null,
        goalReached: null,
        streakCurrent: null,
      };
      await em.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [session.userId]);

      const covered = await this.coveredRanges(em, session.userId, interval);
      const result = computeAcceptedSeconds({
        interval,
        format: session.format,
        foreground: dto.app?.foreground ?? true,
        ebook:
          session.format === BookFormat.EBOOK
            ? { pageTurns: normalizePageTurns(dto.ebook?.pageTurns ?? [], interval) }
            : undefined,
        audio:
          session.format === BookFormat.AUDIO && dto.audio
            ? {
                playingSeconds: dto.audio.playingSeconds,
                playbackRate: dto.audio.playbackRate ?? 1,
              }
            : undefined,
        covered,
        rules,
      });

      const chapterIndex = (session.format === BookFormat.AUDIO ? dto.audio : dto.ebook)
        ?.chapterIndex;
      // Kontent iste'moli: audio tezlashtirilsa bir soniyada
      // bir necha soniyalik material eshitiladi. Chegara —
      // `maxPlaybackRateCounted`: undan tez ijro allaqachon
      // butunlay rad etilgan (`accepted-seconds.ts`).
      const rate =
        session.format === BookFormat.AUDIO
          ? Math.min(dto.audio?.playbackRate ?? 1, rules.maxPlaybackRateCounted)
          : 1;

      for (const range of result.acceptedRanges) {
        const seconds = Math.floor((range.to - range.from) / 1000);
        await em.insert(ActivityInterval, {
          userId: session.userId,
          sessionId: session.id,
          fromAt: new Date(range.from),
          toAt: new Date(range.to),
          chapterIndex: chapterIndex ?? null,
          contentSeconds: Math.round(seconds * rate),
        });
      }

      // Sahifalar oraliq **boshlangan** kunga yoziladi: bitta
      // heartbeat 03:00 chegarasini kesib o'tsa ham, varaqlashlar
      // ikki kunga bo'linib ketmaydi (ularning deyarli hammasi
      // oraliqning o'sha qismida bo'ladi).
      const pagesDay = toDayKey(new Date(interval.from));
      const perDay = splitByDay(result.acceptedRanges);
      if (result.countedPages > 0 && !perDay.has(pagesDay)) {
        // Vaqt qoplangan, sahifalar esa yangi — kun baribir
        // qoidalardan o'tishi kerak.
        perDay.set(pagesDay, 0);
      }

      // Kunlar **xronologik** tartibda ishlanadi: seriya mantig'i
      // shunga tayanadi (`closedThrough` faqat oldinga suriladi).
      // `Map` qo'shilish tartibini saqlagani uchun yuqoridagi
      // `set` eski kunni oxiriga qo'yib yuborishi mumkin.
      const orderedDays = [...perDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1));

      for (const [dayKey, seconds] of orderedDays) {
        const applied = await this.rules.applyActivity(em, {
          userId: session.userId,
          dayKey,
          format: session.format,
          acceptedSeconds: seconds,
          countedPages: dayKey === pagesDay ? result.countedPages : 0,
          sessionId: session.id,
        });
        rewards.acornsEarned += applied.acornsEarned;
        rewards.celebrations.push(...applied.celebrations);
        // Bugungi kun qiymatlari javobga tushadi; o'tgan kunga
        // tushgan vaqt (yarim tun atrofidagi oraliq) seriyani
        // yangilaydi, lekin bugungi ko'rsatkichni almashtirmaydi.
        if (dayKey === today) {
          rewards.minutesToday = applied.minutesToday;
          rewards.goalMinutes = applied.goalMinutes;
          rewards.goalReached = applied.goalReached;
          // Seriya eng yangi kundan olinadi — kunlar xronologik
          // ishlangani uchun bugungi qiymat yakuniy.
          rewards.streakCurrent = applied.streakCurrent;
        } else if (rewards.streakCurrent === null) {
          rewards.streakCurrent = applied.streakCurrent;
        }
      }

      // Bob tugatish kun bo'yicha emas — bir marta, oraliq
      // yozilgandan keyin tekshiriladi.
      rewards.acornsEarned += await this.rules.awardChapters(em, {
        userId: session.userId,
        sessionId: session.id,
        editionId: session.editionId,
        format: session.format,
        // Oraliq qaysi kunga tushgan bo'lsa, yong'oq ham o'sha
        // kunga: oflayn navbat kechagi sessiyani qayta o'ynatganda
        // bugungi kunga yozilsa, reyting davri chegarasida o'tgan
        // davr faolligi yangi davrga tushib qolardi (§4.6).
        dayKey: orderedDays.length ? orderedDays[orderedDays.length - 1][0] : today,
        candidates: chapterIndex === undefined ? [] : [chapterIndex],
      });

      // Kitob tugatildimi (§4.3/5). Faqat foiz kelgan bo'lsa:
      // foizsiz heartbeat chegarani kesib o'ta olmaydi.
      if (percent !== undefined) {
        const book = await this.rules.awardBookFinished(em, {
          userId: session.userId,
          sessionId: session.id,
          bookId: session.bookId,
          format: session.format,
          dayKey: orderedDays.length ? orderedDays[orderedDays.length - 1][0] : today,
          currentPercent: percent,
        });
        rewards.acornsEarned += book.acorns;
        rewards.celebrations.push(...book.celebrations);
      }

      // Daraja tekshiruvi — barcha yong'oq manbalaridan **keyin**,
      // bitta tranzaksiyada: daqiqa, maqsad, seriya, bob va kitob
      // yig'indisi birgalikda chegarani kesib o'tishi mumkin.
      //
      // Yong'oq berilmagan bo'lsa yig'indi o'zgarmagan, ya'ni yangi
      // chegara kesib o'tilishi mumkin emas. Shartsiz chaqiruv
      // `ensure` orqali gamifikatsiya qatorini yaratib yuborardi —
      // va u bilan birga eslatma push'lari yoqilgan holda, hech
      // qanday faollik ko'rsatmagan odamga ham.
      if (rewards.acornsEarned > 0) {
        // Nishon darajadan **oldin**: nishon mukofoti yong'oq
        // beradi, ya'ni u ham chegarani kesib o'tishga hissa
        // qo'shishi mumkin.
        rewards.celebrations.push(...(await this.badges.unlock(em, session.userId, today)));
        rewards.celebrations.push(...(await this.levels.checkLevelUp(em, session.userId)));
        // Sovg'alar eng oxirida: nishon va daraja yong'og'i yo'l
        // chegarasini kesib o'tishi mumkin. Sovg'aning o'z
        // yong'og'i (`ACORN_BONUS`) esa darajani keyingi
        // heartbeat'da oshiradi — aylanma hisobdan qochish uchun.
        rewards.celebrations.push(...(await this.grants.grantEarned(em, session.userId, today)));
      }

      // **Faqat shu so'rovning** yangi kodlari. Eski ro'yxat bilan
      // birlashtirish SQL tomonida bo'ladi: xotiradagi suratdan
      // yozish parallel yozuvchini yo'qotardi. Sessiya yopilganda
      // `SessionSignalsService` ham, oflayn navbat ham shu ustunga
      // **signal** yozadi — ya'ni ayni paytda kelgan heartbeat
      // o'sha signalni o'chirib, g'olibni "toza" qilib qo'yardi
      // (sovrinni bloklovchi shart `flags` ni o'qiydi).
      const added = [...new Set([...result.reasons, ...signals])];
      await em.query(
        `UPDATE activity_sessions SET
           last_seq = GREATEST(last_seq, $2::int),
           last_heartbeat_at = now(),
           raw_seconds = raw_seconds + $3::int,
           accepted_seconds = accepted_seconds + $4::int,
           pages_valid = pages_valid + $5::int,
           acorns_earned = acorns_earned + $8::int,
           end_percent = COALESCE($6::numeric, end_percent),
           -- COALESCE majburiy: ikkala massiv ham bo'sh bo'lsa
           -- array_agg NULL qaytaradi va ustun NOT NULL.
           flags = COALESCE(
             (SELECT array_agg(DISTINCT f) FROM unnest(flags || $7::text[]) AS f),
             '{}'::text[]
           ),
           pages_claimed = pages_claimed + $10::int,
           pages_fast = pages_fast + $11::int,
           -- Operator ishini **faqat signal** yaratadi (§3.7).
           -- Ilgari har qanday bayroq navbat ochardi, shuning
           -- uchun navbatning deyarli hammasi "vaqt nega kamaydi"
           -- degan sabablardan iborat bo'lib qolgan edi. Shart
           -- yangilanishdan **keyingi** to'plam bo'yicha: SET
           -- ichidagi barcha havolalar ustunning eski qiymatini
           -- ko'radi, shuning uchun birlashma qo'lda yoziladi.
           -- Allaqachon hal qilingan sessiya qayta ochilmaydi:
           -- admin qarori avtomatik bekor bo'lmasin.
           review_status = CASE
             WHEN review_status IS NULL AND NOT ((flags || $7::text[]) <@ $9::text[])
               THEN 'OPEN'
             ELSE review_status
           END,
           updated_at = now()
         WHERE id = $1::uuid`,
        [
          session.id,
          dto.seq,
          rawSeconds,
          result.acceptedSeconds,
          result.countedPages,
          percent ?? null,
          added,
          rewards.acornsEarned,
          [...REASON_CODES],
          result.claimedPages,
          result.fastPages,
        ],
      );

      // Javobdagi sessiya yig'indisi shu so'rovni ham qamrasin.
      session.lastSeq = Math.max(session.lastSeq, dto.seq);
      session.acceptedSeconds += result.acceptedSeconds;
      session.pagesValid += result.countedPages;
      session.pagesClaimed += result.claimedPages;
      session.pagesFast += result.fastPages;
      session.acornsEarned += rewards.acornsEarned;
      // Xotiradagi nusxa — faqat javob uchun; parallel yozuvchi
      // qo'shgan kodlar bu yerda ko'rinmasligi mumkin, haqiqat
      // manbai bazada.
      session.flags = [...new Set([...session.flags, ...added])];
      return { result, rewards };
    });
  }
}

/**
 * Xato **vaqtinchalikmi** — ya'ni navbat saqlanib qolsinmi.
 *
 * `HttpException` emas (baza uzildi, kutilmagan dastur xatosi)
 * yoki `5xx` — server tomoni, ma'lumot yaroqli. `4xx` esa
 * mijoz tomonidagi yakuniy xato: eskirgan vaqt, o'chirilgan
 * kitob, yo'qolgan kirish huquqi.
 */
function isRetryable(error: unknown): boolean {
  return !(error instanceof HttpException) || error.getStatus() >= 500;
}

/**
 * Tartiblash kaliti: yaroqsiz sana oxiriga tushadi (u baribir
 * `parseClientTime` da rad etiladi, lekin `NaN` tartiblashni
 * aniqlikdan mahrum qilardi).
 */
function startedAtMs(entry: BatchSessionDto): number {
  const value = Date.parse(entry.startedAt);
  return Number.isNaN(value) ? Number.MAX_SAFE_INTEGER : value;
}

/**
 * Xatoning mashina kodi — oflayn navbat javobi uchun (§4.6).
 *
 * `HttpException` tanasidagi xabar i18n kaliti bo'lib qoladi
 * (`AllExceptionsFilter` uni faqat javob yo'lida tarjima qiladi).
 * Bu yerda aynan kalit kerak: ilova unga qarab sessiyani
 * navbatdan o'chiradi, foydalanuvchiga esa ko'rsatmaydi.
 *
 * Kutilmagan xato kodini tashqariga chiqarmaymiz: ichki xabarda
 * SQL yoki yo'l bo'lishi mumkin.
 */
function reasonOf(error: unknown): string {
  if (error instanceof HttpException) {
    const body = error.getResponse();
    const message = typeof body === 'string' ? body : (body as { message?: unknown }).message;
    if (typeof message === 'string') {
      return message;
    }
    if (Array.isArray(message) && typeof message[0] === 'string') {
      return message[0];
    }
  }
  return 'gamification.batch_failed';
}

/** Postgres unikal indeks buzilishi (`23505`). */
function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === '23505';
}
