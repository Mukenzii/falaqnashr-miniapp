import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  FindOptionsWhere,
  ILike,
  IsNull,
  MoreThan,
  Not,
  Repository,
} from 'typeorm';
import { PaginatedResult } from '@common/dto/paginated-result';
import { AccessService } from '@modules/access/access.service';
import { Book } from '@modules/catalog/books/book.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { AcornCode } from '@modules/gamification/acorn-code.enum';
import { AcornLedgerService } from '@modules/gamification/acorn-ledger.service';
import { BadgesService } from '@modules/gamification/badges.service';
import { CelebrationView } from '@modules/gamification/celebrations.service';
import { toDayKey } from '@modules/gamification/day-key';
import { GamificationSettingsService } from '@modules/gamification/gamification-settings.service';
import { QUOTE_CATEGORIES_DEFAULT } from '@modules/settings/defaults/quote-categories.defaults';
import { SettingsService } from '@modules/settings/settings.service';
import { HIGHLIGHT_CLIENT_ID_MAX, Highlight } from './highlight.entity';
import {
  BookHighlightsQueryDto,
  CreateHighlightDto,
  CreatedHighlightDto,
  HighlightDto,
  MyHighlightsQueryDto,
  UpdateHighlightDto,
} from './dto/highlight.dto';

/**
 * Mukofot uchun matnning eng kichik uzunligi (§3.26 — "masalan 15").
 *
 * Admin `earnRules[HIGHLIGHT].params.minChars` bilan o'zgartiradi.
 * Qisqa matn **rad etilmaydi**: saqlanadi, faqat `acornsAwarded: 0`
 * — bir so'zni belgilash ham o'quvchining haqqi, lekin uni yong'oq
 * manbasiga aylantirsak, bir harfli belgilashlar bilan kuniga
 * 20 yong'oq yig'ib olinardi.
 */
const DEFAULT_MIN_CHARS = 15;

/** Bitta kitob uchun qaytariladigan iqtiboslar chegarasi. */
const BOOK_LIST_LIMIT = 1000;

@Injectable()
export class HighlightsService {
  private readonly logger = new Logger(HighlightsService.name);

  constructor(
    @InjectRepository(Highlight)
    private readonly repo: Repository<Highlight>,
    @InjectRepository(Book)
    private readonly books: Repository<Book>,
    private readonly dataSource: DataSource,
    private readonly access: AccessService,
    private readonly settings: SettingsService,
    private readonly gamification: GamificationSettingsService,
    private readonly ledger: AcornLedgerService,
    private readonly badges: BadgesService,
  ) {}

  /**
   * Iqtibos yaratadi yoki (bir xil `clientId` da) yangilaydi.
   *
   * Hammasi bitta tranzaksiyada: yozuv saqlanib yong'oq
   * berilmasa, foydalanuvchi mukofotsiz qolar va takror so'rov
   * `clientId` bo'yicha "allaqachon bor" deb qaytib, mukofot
   * **abadiy** yo'qolardi.
   */
  async create(
    userId: string,
    bookId: string,
    dto: CreateHighlightDto,
  ): Promise<CreatedHighlightDto> {
    await this.assertBookAccess(userId, bookId);
    await this.assertCategory(dto.categoryCode);

    try {
      return await this.runCreate(userId, bookId, dto);
    } catch (error) {
      // "O'qib-keyin-yozish" musobaqasi: bir vaqtda kelgan ikkinchi
      // so'rov ham bo'sh natija ko'rgan bo'lishi mumkin (ilova
      // oflayn navbatini qayta yuborganda bu odatiy hol). Qisman
      // unikal indeks (`UQ_highlights_user_client`) ikkinchisini rad
      // etadi — unda **bir marta qayta urinamiz**: endi qator bor,
      // ya'ni yangilash yo'liga tushadi va yong'oq ledger kaliti
      // bilan ikkilanmaydi. Tranzaksiya bekor bo'lganidan keyin
      // o'sha `em` da so'rov qilib bo'lmaydi, shuning uchun
      // tashqarida.
      if (!dto.clientId || !isUniqueViolation(error)) {
        throw error;
      }
      return this.runCreate(userId, bookId, dto);
    }
  }

  /** Tranzaksiyadagi asosiy yo'l (yaratish yoki yangilash). */
  private async runCreate(
    userId: string,
    bookId: string,
    dto: CreateHighlightDto,
  ): Promise<CreatedHighlightDto> {
    return this.dataSource.transaction(async (em) => {
      const existing = dto.clientId
        ? await em.findOne(Highlight, {
            where: { userId, clientId: dto.clientId },
            // O'chirilgani ham olinadi: ilova o'sha `clientId` ni
            // qayta yuborsa yangi qator emas, **tiklash** bo'lishi
            // kerak — aks holda unikal indeks ikkinchi nusxani
            // rad etardi.
            withDeleted: true,
          })
        : null;

      // Bitta `clientId` — bitta iqtibos. Boshqa kitob bilan kelsa
      // bu ilovadagi xato: jimgina yangilansa, matn va joy
      // almashar, kitob esa eskisi bo'lib qolar va iqtibos
      // boshqa kitobning matnini ko'rsatib turardi.
      if (existing && existing.bookId !== bookId) {
        throw new BadRequestException('content.highlight_client_id_conflict');
      }

      const row = existing
        ? this.applyCreate(existing, dto)
        : this.applyCreate(
            em.create(Highlight, {
              userId,
              bookId,
              clientId: dto.clientId ?? null,
              note: null,
              editionId: null,
              // Ilova vaqt yubormasa — hozir (ustun `null` emas).
              clientCreatedAt: new Date(),
            }),
            dto,
          );
      // Tiklash: o'chirilgan iqtibos qayta yuborilsa ko'rinadi.
      row.deletedAt = null;
      const saved = await em.save(Highlight, row);

      const { acorns, celebrations } = await this.reward(em, userId, saved, dto);
      return { ...HighlightDto.from(saved), acornsAwarded: acorns, celebrations };
    });
  }

  /**
   * Mukofot va nishon tekshiruvi.
   *
   * Idempotentlik kaliti `clientId` ga tayanadi (bo'lmasa server
   * id'siga): o'chirib qayta yuborish yong'oqni ikkilantirmaydi va
   * kunlik chegara hisobidan ham chiqmaydi (§3.26).
   */
  private async reward(
    em: EntityManager,
    userId: string,
    row: Highlight,
    dto: CreateHighlightDto,
  ): Promise<{ acorns: number; celebrations: CelebrationView[] }> {
    const rules = await this.gamification.getEarnRules();
    const rule = rules[AcornCode.HIGHLIGHT];
    const minChars = positiveInt(rule.params.minChars) ?? DEFAULT_MIN_CHARS;

    if (row.text.trim().length < minChars || (await this.isLateSync(row))) {
      return { acorns: 0, celebrations: [] };
    }

    const dayKey = toDayKey(new Date());
    const award = await this.ledger.awardByRule(
      rule,
      {
        userId,
        idempotencyKey: idempotencyKeyFor(userId, row, dto.clientId),
        dayKey,
        meta: { highlightId: row.id, bookId: row.bookId },
      },
      em,
    );
    if (!award.awarded) {
      return { acorns: 0, celebrations: [] };
    }

    // `Iqtibosshunos` (25 ta) shu yerda ochilishi mumkin — javobda
    // darhol qaytadi, ya'ni ilova keyingi heartbeat'ni kutmaydi.
    const celebrations = await this.badges.unlock(em, userId, dayKey);
    return { acorns: award.amount, celebrations };
  }

  /**
   * Juda eski iqtibos — ilk sinxronda kelgan qurilma yozuvi (Q18).
   *
   * Nega kerak: ilova Hive'dagi yuzlab eski iqtibosni birinchi
   * sinxronda yuboradi va ularning har biri uchun yong'oq berish
   * "+2 × kuniga 10" ni kunlar davomida sovg'aga aylantirardi,
   * holbuki ular v2 dan oldin yozilgan.
   *
   * Chegara — kechikkan hodisalar uchun **mavjud** oyna
   * (`lateEventStreakWindowHours`, standart 72 soat): seriya
   * tuzatishida ham aynan shu savol hal qilinadi, ya'ni ikkinchi
   * sozlama kiritish kerak emas. Vaqti ko'rsatilmagan iqtibos
   * (ilova `createdAt` yubormasa) hozir yaratilgan hisoblanadi.
   */
  private async isLateSync(row: Highlight): Promise<boolean> {
    const { lateEventStreakWindowHours } = await this.gamification.getGeneral();
    const cutoff = Date.now() - lateEventStreakWindowHours * 60 * 60 * 1000;
    return row.clientCreatedAt.getTime() < cutoff;
  }

  /**
   * Yaratish/tiklashda maydonlarni qo'llaydi.
   *
   * `text` va `locator` **yangilanadi** (ilova oflaynda tahrirlab
   * yuborishi mumkin), lekin `clientCreatedAt` faqat berilganda —
   * takror so'rov vaqtni o'zgartirib, eski iqtibosni "bugungi"
   * qilib yuborishi kerak emas.
   */
  private applyCreate(row: Highlight, dto: CreateHighlightDto): Highlight {
    row.categoryCode = dto.categoryCode;
    row.text = dto.text;
    row.locator = dto.locator;
    if (dto.note !== undefined) row.note = dto.note;
    if (dto.editionId !== undefined) row.editionId = dto.editionId;
    if (dto.createdAt !== undefined) row.clientCreatedAt = new Date(dto.createdAt);
    return row;
  }

  /** Kitob bo'yicha to'liq ro'yxat — sahifalanmaydi (§3.26). */
  async listForBook(
    userId: string,
    bookId: string,
    query: BookHighlightsQueryDto,
  ): Promise<HighlightDto[]> {
    const where: FindOptionsWhere<Highlight> = { userId, bookId };
    if (query.category) where.categoryCode = query.category;
    if (query.hasNote) where.note = Not(IsNull());

    // `updatedSince` berilsa **o'chirilganlar ham** qaytadi: ilova
    // boshqa qurilmada o'chirilgan nusxani shundan biladi.
    const since = query.updatedSince ? new Date(query.updatedSince) : null;
    if (since) where.updatedAt = MoreThan(since);

    const rows = await this.repo.find({
      where,
      withDeleted: since !== null,
      // Tartib **ko'rinadigan sana bo'yicha** (`clientCreatedAt`),
      // serverga yozilish vaqti bo'yicha emas: oflayn navbat bir
      // sekundda yozilgan uchta iqtibosni ilova turli kunlar deb
      // ko'rsatardi, tartibi esa yozilish tartibida qolardi.
      order: { clientCreatedAt: 'DESC' },
      take: BOOK_LIST_LIMIT,
    });
    return rows.map((row) => HighlightDto.from(row));
  }

  /** Barcha kitoblar bo'yicha — "Iqtiboslar" ekrani (§3.26). */
  async listMine(
    userId: string,
    query: MyHighlightsQueryDto,
  ): Promise<PaginatedResult<HighlightDto>> {
    const base: FindOptionsWhere<Highlight> = { userId };
    if (query.category) base.categoryCode = query.category;
    if (query.hasNote) base.note = Not(IsNull());

    // `search` **amalga oshiriladi**: u `PaginationDto` dan meros
    // keladi, ya'ni Swagger'da ko'rinadi va validatsiyadan o'tadi.
    // Jimgina e'tiborsiz qoldirilsa, ilova qidiruv ishlayapti deb
    // o'ylab, filtrsiz ro'yxat olardi. Matn **va** izoh bo'yicha,
    // shuning uchun `where` massiv (TypeORM da bu — OR).
    const term = query.search?.trim();
    const where: FindOptionsWhere<Highlight>[] | FindOptionsWhere<Highlight> = term
      ? [
          { ...base, text: ILike(`%${term}%`) },
          { ...base, note: ILike(`%${term}%`) },
        ]
      : base;

    const [rows, total] = await this.repo.findAndCount({
      where,
      order: { clientCreatedAt: 'DESC' },
      skip: query.skip,
      take: query.limit,
    });
    return new PaginatedResult(
      rows.map((row) => HighlightDto.from(row)),
      total,
      query.page,
      query.limit,
    );
  }

  async update(
    userId: string,
    idOrClientId: string,
    dto: UpdateHighlightDto,
  ): Promise<HighlightDto> {
    if (dto.categoryCode !== undefined) {
      await this.assertCategory(dto.categoryCode);
    }
    const row = await this.findOwn(userId, idOrClientId);
    if (dto.categoryCode !== undefined) row.categoryCode = dto.categoryCode;
    // `null` — izohni o'chirish; `undefined` — tegilmaydi.
    if (dto.note !== undefined) row.note = dto.note;
    return HighlightDto.from(await this.repo.save(row));
  }

  /**
   * O'chiradi (soft-delete).
   *
   * Yong'oq **qaytarilmaydi** va kunlik chegara hisobida qoladi
   * (§3.26): aks holda o'chirib qayta yaratish bilan chegarani
   * aylanib o'tish mumkin bo'lardi.
   */
  async remove(userId: string, idOrClientId: string): Promise<void> {
    const row = await this.findOwn(userId, idOrClientId);
    await this.repo.softRemove(row);
  }

  /**
   * `:id` o'rnida `clientId` ham qabul qilinadi (§3.26): oflaynda
   * yaratilgan iqtibosda ilovada hali server id'si yo'q.
   *
   * `userId` shartda — boshqa odamning iqtibosini tahrirlab yoki
   * o'chirib bo'lmasin.
   */
  private async findOwn(userId: string, idOrClientId: string): Promise<Highlight> {
    // Uzunlik chegarasi: `clientId` ustuni 64 belgi, UUID esa 36 —
    // bundan uzun qiymat hech qachon mos kelmaydi, ya'ni uni
    // bazaga olib borishning hojati yo'q.
    if (idOrClientId.length > HIGHLIGHT_CLIENT_ID_MAX) {
      throw new NotFoundException('content.highlight_not_found');
    }
    const byId = isUuid(idOrClientId)
      ? await this.repo.findOne({ where: { userId, id: idOrClientId } })
      : null;
    const row = byId ?? (await this.repo.findOne({ where: { userId, clientId: idOrClientId } }));
    if (!row) {
      throw new NotFoundException('content.highlight_not_found');
    }
    return row;
  }

  /**
   * Turkum kodi sozlamada bormi.
   *
   * **Arxivdagilar ham** qabul qilinadi (`content.md` §2): eski
   * iqtibosni tahrirlash yoki ilk sinxronda yuborish arxivlangan
   * turkum bilan bo'lishi mumkin.
   */
  private async assertCategory(code: string): Promise<void> {
    const raw = await this.settings.get('quoteCategories');
    const stored = (raw as { categories?: unknown })?.categories;
    // Sozlama hali urug'lanmagan bo'lsa (yangi muhitda `seed:settings`
    // dan oldingi oyna) **standart ro'yxat** ishlatiladi: tekshiruvni
    // butunlay o'chirib qo'yish noma'lum kodni bazaga kiritar va u
    // ilovadagi `colorIndex` xaritasini buzardi.
    const categories = Array.isArray(stored) ? stored : QUOTE_CATEGORIES_DEFAULT.categories;
    if (!Array.isArray(stored)) {
      this.logger.warn("`quoteCategories` o'qilmadi — standart ro'yxat bo'yicha tekshirildi.");
    }
    const known = categories.some((item) => (item as { code?: unknown })?.code === code);
    if (!known) {
      throw new BadRequestException('content.highlight_category_unknown');
    }
  }

  /**
   * Kitobga kirish huquqi.
   *
   * Xatcho'pdan farqli: iqtibos **yong'oq beradi**, ya'ni tekshiruv
   * bo'lmasa, kitobni ocholmaydigan odam ham kuniga 20 yong'oq
   * yig'ib olardi.
   */
  private async assertBookAccess(userId: string, bookId: string): Promise<void> {
    const book = await this.books.findOne({ where: { id: bookId } });
    if (!book) {
      throw new NotFoundException('content.book_not_found');
    }
    const access = await this.access.resolveAccess(userId, book, BookFormat.EBOOK);
    if (!access.allowed) {
      throw new ForbiddenException('license.access_denied');
    }
  }
}

/**
 * Yong'oq kaliti.
 *
 * `clientId` bor bo'lsa — o'sha: o'chirib qayta yuborish ham
 * bitta hodisa bo'lib qoladi.
 *
 * Bo'lmasa — **mazmundan** (kitob + joy + matn hash'i), server
 * id'sidan emas. Sabab: har yangi qator yangi UUID oladi, ya'ni
 * `clientId` yubormaydigan ilova bitta iqtibosni o'chirib qayta
 * yaratish bilan kuniga 10 ta yangi ledger yozuvi yasar va uch
 * kunda bitta haqiqiy iqtibos bilan `Iqtibosshunos` nishonini
 * (+20) olib ketardi. Mazmun kaliti bilan oddiy tarmoq qayta
 * urinishi ham idempotent bo'ladi.
 *
 * Uzunligi: `HL:` + uuid + `:` + uuid + `:` + 40 belgi ≈ 117,
 * ustun esa 200 (`acorn_ledger.idempotency_key`).
 */
function idempotencyKeyFor(userId: string, row: Highlight, clientId?: string): string {
  if (clientId) {
    return `HL:${userId}:${clientId}`;
  }
  const { blockStart, offStart, blockEnd, offEnd } = row.locator;
  const fingerprint = createHash('sha1')
    .update(`${blockStart}:${offStart}:${blockEnd}:${offEnd}:${row.text}`)
    .digest('hex');
  return `HL:${userId}:${row.bookId}:${fingerprint}`;
}

/**
 * Unikal cheklov buzilishi (`23505`).
 *
 * TypeORM xatoni o'rab berishi mumkin, shuning uchun `driverError`
 * ham qaraladi (`library.service.ts` dagi naqsh).
 */
function isUniqueViolation(error: unknown): boolean {
  const candidate = error as { code?: string; driverError?: { code?: string } } | null;
  return candidate?.code === '23505' || candidate?.driverError?.code === '23505';
}

/** `params` dagi qiymat — musbat butun bo'lsa. */
function positiveInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}
