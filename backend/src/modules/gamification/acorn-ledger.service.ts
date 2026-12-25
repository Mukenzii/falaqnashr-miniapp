import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { PaginatedResult, PaginationDto } from '@common/dto';
import { AcornCode, SYSTEM_CODE_LEADERBOARD } from './acorn-code.enum';
import { AcornLedger } from './acorn-ledger.entity';
import { LevelService } from './level.service';
import { UserGamification } from './user-gamification.entity';
import { DayKey, dayKeyDiff, toDayKey } from './day-key';
import { EarnRule } from './earn-rules';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Hodisa qaysi oynadagi kunga yozilishi mumkin (§4.4: 30 kundan
 * eski rad etiladi; kelajak — faqat soat farqi uchun bir kun).
 */
const MAX_PAST_DAYS = 30;
const MAX_FUTURE_DAYS = 1;

/** Bitta yong'oq berish so'rovi. */
export interface AwardInput {
  userId: string;
  code: AcornCode;
  amount: number;
  /** Takrorlanmas kalit (§4.5) — bir hodisa, bir yozuv. */
  idempotencyKey: string;
  countsForLeaderboard: boolean;
  /** Hodisa qaysi kunga tegishli; berilmasa — hozirgi kun. */
  dayKey?: DayKey;
  sessionId?: string | null;
  /** Teskari yozuvda — bekor qilinayotgan yozuv. */
  reversesId?: string | null;
  meta?: Record<string, unknown> | null;
}

export interface AwardResult {
  /** Yozuv yaratildimi (`false` — bu hodisa allaqachon hisoblangan). */
  awarded: boolean;
  /** Haqiqatan berilgan miqdor (chegara tufayli so'ralganidan kam bo'lishi mumkin). */
  amount: number;
  /**
   * Berilmaganining sababi kunlik chegarami.
   *
   * `awarded: false` ikki holatda qaytadi — kunlik chegara va
   * takroriy kalit. Chaqiruvchi ularni farqlashi kerak: chegarada
   * halqani to'xtatish o'rinli, takroriy kalitda esa keyingi
   * hodisalar hali berilishi mumkin.
   */
  capped?: boolean;
}

/**
 * Sessiyani bekor qilish natijasi.
 *
 * `entries` — qaytarilgan ledger yozuvlari soni, `acorns` —
 * jami yong'oq. Ikkisi aralashtirilmasin: operatorga
 * ko'rsatiladigan raqam — yong'oq (§3.4).
 */
export interface ReverseResult {
  entries: number;
  acorns: number;
}

@Injectable()
export class AcornLedgerService {
  private readonly logger = new Logger(AcornLedgerService.name);

  constructor(
    @InjectRepository(AcornLedger)
    private readonly repo: Repository<AcornLedger>,
    private readonly dataSource: DataSource,
    private readonly levels: LevelService,
  ) {}

  /**
   * Yong'oq beradi (idempotent).
   *
   * Yozuv va `acornsTotal` **bitta tranzaksiyada** o'zgaradi — kesh
   * ledgerdan ajralib qolmasligi kerak. Takroriy kalit kelsa, hech
   * narsa yozilmaydi va `awarded: false` qaytadi: qayta yuborilgan
   * heartbeat yoki oflayn batch qo'shimcha yong'oq bermasin.
   */
  async award(input: AwardInput, manager?: EntityManager): Promise<AwardResult> {
    return this.inTransaction(manager, (em) => this.insertAward(em, input));
  }

  /**
   * Shu idempotentlik kaliti bilan berilgan yong'oq miqdori.
   *
   * To'lov holatini so'rayotgan ilova "+100 yong'oq" ni o'zida
   * yozib qo'ymasligi kerak: qoida admin panelidan o'zgaradi
   * (§6). Yozuv yo'q bo'lsa 0 — mukofot hali berilmagan yoki
   * chegara ishlagan.
   */
  async awardedAmount(idempotencyKey: string): Promise<number> {
    const row = await this.repo.findOne({
      where: { idempotencyKey },
      select: { id: true, amount: true },
    });
    return row?.amount ?? 0;
  }

  /**
   * Qoida bo'yicha yong'oq beradi: nofaol qoida o'tkazib yuboriladi,
   * kunlik chegara esa qolgan miqdorgacha qisqartiradi.
   */
  async awardByRule(
    rule: EarnRule,
    input: Omit<AwardInput, 'amount' | 'code' | 'countsForLeaderboard'>,
    manager?: EntityManager,
  ): Promise<AwardResult> {
    if (!rule.isActive || rule.amount <= 0) {
      return { awarded: false, amount: 0 };
    }

    const run = async (em: EntityManager): Promise<AwardResult> => {
      const dayKey = this.safeDayKey(input.dayKey);
      // Chegara "o'qib-keyin-yoz": qulfsiz ikkita parallel heartbeat
      // ikkalasi ham "chegaraga yetmadi" deb ko'rib, ikkalasi ham
      // yozardi. Qulf foydalanuvchi qatori bo'yicha — bir odamning
      // o'z hodisalari ketma-ket bajariladi, boshqalarga ta'siri yo'q.
      await this.lockUser(em, input.userId);
      const allowed = await this.remainingForDay(em, input.userId, rule, dayKey);
      if (allowed <= 0) {
        return { awarded: false, amount: 0, capped: true };
      }

      return this.insertAward(em, {
        ...input,
        dayKey,
        code: rule.code,
        amount: Math.min(rule.amount, allowed),
        countsForLeaderboard: rule.countsForLeaderboard,
      });
    };

    return this.inTransaction(manager, run);
  }

  /**
   * Berilgan managerda tranzaksiya ochiq bo'lsa — o'shanda, aks
   * holda yangi tranzaksiyada bajaradi.
   *
   * Yozuv va balans keshi **doim birga** commit bo'lishi shart.
   * Chaqiruvchi tranzaksiyasiz manager (masalan `dataSource.manager`)
   * bersa, ikkala so'rov alohida autocommit bo'lib, biri yiqilsa
   * kesh ledgerdan ajralib qolardi.
   */
  private inTransaction<T>(
    manager: EntityManager | undefined,
    run: (em: EntityManager) => Promise<T>,
  ): Promise<T> {
    return manager?.queryRunner?.isTransactionActive
      ? run(manager)
      : this.dataSource.transaction(run);
  }

  /**
   * Sessiyadan kelgan barcha yong'oqni qaytaradi (anti-cheat,
   * `ADMIN_PANEL.md §2.18`).
   *
   * Har asl yozuv uchun bitta teskari yozuv: `amount = −asl` va
   * `reversesId`. `countsForLeaderboard` asl yozuvdan **nusxalanadi**
   * — aks holda reytingdan olib tashlanishi kerak bo'lgan ball
   * o'rnida qolardi (§3.5).
   */
  async reverseSession(
    sessionId: string,
    reason: string,
    manager?: EntityManager,
  ): Promise<ReverseResult> {
    // Chaqiruvchining tranzaksiyasida ishlaydi. Alohida ulanish
    // olinsa, chaqiruvchi `user_gamification` qatorini qulflab
    // turgan holatda ichki tranzaksiya o'sha qatorni kutib
    // qolar va ikkalasi bir-birini abadiy kutardi.
    return this.inTransaction(manager, async (em) => {
      const rows = await em
        .createQueryBuilder(AcornLedger, 'l')
        .where('l.session_id = :sessionId', { sessionId })
        // Oldingi teskari yozuvlar qayta teskarilanmasin.
        .andWhere('l.code != :reversal', { reversal: AcornCode.SESSION_REVERSAL })
        .getMany();

      const affected = new Set<string>();
      let entries = 0;
      // Yozuvlar soni va yong'oq miqdori — **boshqa-boshqa**
      // narsalar: operatorga "nechta yozuv" emas, "qancha
      // yong'oq qaytarildi" ko'rsatiladi (§3.4).
      let acorns = 0;
      for (const row of rows) {
        const result = await this.insertAward(em, {
          userId: row.userId,
          code: AcornCode.SESSION_REVERSAL,
          amount: -row.amount,
          // Asl yozuv id'si kalitda: bitta sessiya ikki marta bekor
          // qilinsa ham yong'oq ikki baravar yechilmaydi.
          idempotencyKey: `REV:${row.id}`,
          countsForLeaderboard: row.countsForLeaderboard,
          dayKey: row.dayKey,
          sessionId,
          reversesId: row.id,
          meta: { reason, reversesCode: row.code },
        });
        if (result.awarded) {
          entries += 1;
          acorns += Math.abs(result.amount);
          affected.add(row.userId);
        }
      }

      // Daraja ham qaytariladi: yong'oq yechilib, daraja qolsa
      // firibgar ololmagan avatar, ramka va sovg'a qutisini
      // ushlab qolardi — jazo faqat yarmi ishlardi.
      for (const userId of affected) {
        await this.levels.recomputeLevel(em, userId);
      }
      return { entries, acorns };
    });
  }

  /** Joriy balans (kesh qatori; yo'q bo'lsa 0). */
  async balance(userId: string): Promise<number> {
    const row = await this.dataSource
      .getRepository(UserGamification)
      .findOne({ where: { userId }, select: { userId: true, acornsTotal: true } });
    return row?.acornsTotal ?? 0;
  }

  /** Foydalanuvchi ledgeri (eng yangisi birinchi). */
  async history(userId: string, pagination: PaginationDto): Promise<PaginatedResult<AcornLedger>> {
    const [items, total] = await this.repo.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      skip: pagination.skip,
      take: pagination.limit,
    });
    return new PaginatedResult<AcornLedger>(items, total, pagination.page, pagination.limit);
  }

  /**
   * Kun kalitini ruxsat etilgan oynaga qisadi.
   *
   * Oflayn hodisa o'z kuniga yozilishi kerak (§4.6), lekin mijoz
   * ko'rsatgan kun cheksiz bo'lsa — har so'rovda boshqa kun berib,
   * kunlik chegarani cheksiz qayta tiklash mumkin bo'lardi. Sessiya
   * qatlami mijoz vaqtini allaqachon tekshiradi (§4.4), bu esa
   * ikkinchi to'siq: kalit oynadan chiqsa, u **jimgina
   * tashlanmaydi** — chegaraga qisiladi va ogohlantirish yoziladi.
   */
  private safeDayKey(requested?: DayKey): DayKey {
    const today = toDayKey(new Date());
    if (!requested) {
      return today;
    }

    const diff = dayKeyDiff(today, requested);
    if (diff > MAX_FUTURE_DAYS || diff < -MAX_PAST_DAYS) {
      this.logger.warn(`Kun kaliti oynadan tashqarida (${requested}, bugun ${today}) — qisildi.`);
      return diff > 0 ? today : toDayKey(new Date(Date.now() - MAX_PAST_DAYS * DAY_MS));
    }
    return requested;
  }

  /**
   * Foydalanuvchining holat qatorini qulflaydi.
   *
   * Qator hali bo'lmasligi mumkin (birinchi yong'oq), shuning uchun
   * avval bo'sh qator qo'yiladi — `FOR UPDATE` mavjud bo'lmagan
   * qatorni qulflay olmaydi.
   */
  private async lockUser(em: EntityManager, userId: string): Promise<void> {
    await em.query(
      `INSERT INTO user_gamification (user_id, acorns_total) VALUES ($1, 0)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    );
    await em.query('SELECT 1 FROM user_gamification WHERE user_id = $1 FOR UPDATE', [userId]);
  }

  /**
   * Kunlik chegaradan qolgan miqdor.
   *
   * `capUnit: 'COUNT'` da hodisalar soni sanaladi (iqtibos: kuniga
   * 10 ta), `'AMOUNT'` da esa berilgan yong'oq (faol daqiqa: kuniga
   * 60 yong'oq).
   */
  private async remainingForDay(
    em: EntityManager,
    userId: string,
    rule: EarnRule,
    dayKey: DayKey,
  ): Promise<number> {
    if (rule.dailyCap === null) {
      return rule.amount;
    }

    const row = await em
      .createQueryBuilder(AcornLedger, 'l')
      .select('COALESCE(SUM(l.amount), 0)', 'amount')
      .addSelect('COUNT(*)', 'count')
      .where('l.user_id = :userId', { userId })
      .andWhere('l.code = :code', { code: rule.code })
      .andWhere('l.day_key = :dayKey', { dayKey })
      .getRawOne<{ amount: string; count: string }>();

    const used = rule.capUnit === 'COUNT' ? Number(row?.count ?? 0) : Number(row?.amount ?? 0);
    const remaining = rule.dailyCap - used;
    if (remaining <= 0) {
      return 0;
    }
    // `COUNT` da chegara **hodisalar soniga** qo'yiladi: o'rin
    // qolgan bo'lsa, qoida miqdori to'liq beriladi (iqtibos: 10 ta
    // hodisa × 2 yong'oq = 20). `AMOUNT` da esa yig'indi cheklanadi.
    return rule.capUnit === 'COUNT' ? rule.amount : Math.min(rule.amount, remaining);
  }

  /**
   * Yozuvni qo'shadi va balansni yangilaydi.
   *
   * Idempotentlik **bazada**: unikal indeks konflikti jimgina
   * o'tkazib yuboriladi, shunda parallel ikki heartbeat ham bitta
   * yozuv qoldiradi.
   */
  private async insertAward(em: EntityManager, input: AwardInput): Promise<AwardResult> {
    const dayKey = this.safeDayKey(input.dayKey);
    // Tizim kodlarida bayroq **kodda** belgilangan (§3.5, Q4):
    // chaqiruvchi `true` bersa ham, qo'lda tuzatish yoki sovg'a
    // bonusi reytingga tusha olmaydi.
    const countsForLeaderboard = SYSTEM_CODE_LEADERBOARD[input.code] ?? input.countsForLeaderboard;

    const inserted = await em
      .createQueryBuilder()
      .insert()
      .into(AcornLedger)
      .values({
        userId: input.userId,
        code: input.code,
        amount: input.amount,
        idempotencyKey: input.idempotencyKey,
        dayKey,
        countsForLeaderboard,
        sessionId: input.sessionId ?? null,
        reversesId: input.reversesId ?? null,
        meta: (input.meta ?? null) as never,
      })
      .orIgnore()
      .execute();

    if (!inserted.identifiers.length || !inserted.identifiers[0]) {
      return { awarded: false, amount: 0 };
    }

    await this.bumpTotal(em, input.userId, input.amount);
    return { awarded: true, amount: input.amount };
  }

  /**
   * Balans keshini oshiradi (qator yo'q bo'lsa yaratadi).
   *
   * `ON CONFLICT DO UPDATE` — ikki parallel yozuv bir vaqtda kelsa
   * ham yig'indi yo'qolmaydi (o'qib-yozish poygasi yo'q).
   */
  private async bumpTotal(em: EntityManager, userId: string, amount: number): Promise<void> {
    await em.query(
      `INSERT INTO user_gamification (user_id, acorns_total)
       VALUES ($1, $2)
       ON CONFLICT (user_id)
       DO UPDATE SET acorns_total = user_gamification.acorns_total + EXCLUDED.acorns_total,
                     updated_at = now()`,
      [userId, amount],
    );
  }
}
