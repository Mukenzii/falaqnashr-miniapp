import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, LessThan, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { PaginatedResult, PaginationDto } from '@common/dto';
import { LocalizedText, currentLang, localize } from '@common/localization';
import { Book } from '@modules/catalog/books/book.entity';
import { stripTocFromList } from '@modules/catalog/books/book-list.util';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { AssetKind } from '@modules/content/asset-kind.enum';
import { AssetStatus } from '@modules/content/asset-status.enum';
import { DEFAULT_COMPLETION_PERCENT, ProgressRules } from './progress-rules';
import { PurchaseStatus } from '@modules/purchase/purchase-status.enum';
import { SavedBook } from './saved-book.entity';
import { ReadingProgress } from './reading-progress.entity';
import { Bookmark } from './bookmark.entity';
import {
  BookProgressStatus,
  BookmarkDto,
  ContinueDto,
  CreateBookmarkDto,
  LibraryCountsDto,
  LibrarySort,
  LibraryTab,
  MyProgressDto,
  ProgressDetailDto,
  ProgressDto,
  UpsertProgressDto,
} from './dto/library.dto';

/**
 * Kitob "o'qib/eshitib tugatilgan" deb hisoblanadigan minimal progress foizi.
 *
 * @deprecated Chegara endi adminkadan boshqariladi — `ProgressRules`
 * `earnRules[BOOK_FINISHED].params.thresholdPercent` ni o'qiydi. Bu
 * konstanta faqat eski chaqiruvchilar uchun qoldirilgan.
 */
export const COMPLETION_PERCENT = DEFAULT_COMPLETION_PERCENT;

/**
 * Qurilma vaqti shuncha vaqtdan ortiq orqada bo'lsa, unga ishonilmaydi va
 * server vaqti olinadi. Haqiqiy oflayn yozuv bu oynadan chiqmaydi; undan
 * uzoqdagi qiymat — soati adashgan qurilma.
 */
const MAX_OFFLINE_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Bitta bosma sahifani o'qishga ketadigan taxminiy daqiqa (§3.18). */
const MINUTES_PER_PAGE = 1.2;

/** Audio bobi: tartib raqami, davomiyligi va (bo'lsa) sarlavhasi. */
interface AudioChapter {
  order: number;
  durationSeconds: number;
  title?: LocalizedText | null;
}

/**
 * Progressi yo'q kitob uchun (§3.20: "Boshlanmagan").
 *
 * Har safar yangi obyekt: bitta umumiy nusxa bo'lsa, kelajakda kimdir uni
 * joyida o'zgartirsa, jarayon umri davomida barcha foydalanuvchilarning
 * "Boshlanmagan" holati buzilgan bo'lardi.
 */
const emptyProgress = (): MyProgressDto => ({
  percent: 0,
  status: BookProgressStatus.NOT_STARTED,
  lastFormat: null,
  chapterTitle: null,
  remainingMinutes: null,
  lastOpenedAt: null,
});

/** Foizni ustun aniqligiga (`numeric(5,2)`) keltiradi. */
function roundPercent(value: number): number {
  return Math.round(value * 100) / 100;
}

@Injectable()
export class LibraryService {
  constructor(
    @InjectRepository(SavedBook)
    private readonly savedRepo: Repository<SavedBook>,
    @InjectRepository(ReadingProgress)
    private readonly progressRepo: Repository<ReadingProgress>,
    @InjectRepository(Bookmark)
    private readonly bookmarkRepo: Repository<Bookmark>,
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    @InjectRepository(EncryptedAsset)
    private readonly assetRepo: Repository<EncryptedAsset>,
    private readonly rules: ProgressRules,
    private readonly dataSource: DataSource,
  ) {}

  // ── Kutubxona tablari ───────────────────────────────────────────

  /**
   * Kutubxona ro'yxati (tab bo'yicha). Sahifalash **bazada** bajariladi:
   * manbalar (saved/purchase/license/progress) UNION qilinib, kitob bo'yicha
   * dedup va eng so'nggi faollik bo'yicha tartiblab, LIMIT/OFFSET bilan faqat
   * kerakli sahifa olinadi (butun jadvalni xotiraga yuklamaydi).
   */
  async list(
    userId: string,
    tab: LibraryTab,
    pagination: PaginationDto,
    sort: LibrarySort = LibrarySort.RECENT,
  ): Promise<PaginatedResult<Book>> {
    const union = this.tabSources(tab).join(' UNION ALL ');
    const audioFilter = this.audioOnlyFilter(tab);
    // `books` ga JOIN ikki ish qiladi: tartiblash uchun nom beradi va
    // o'chirilgan kitoblarni chiqarib tashlaydi. Ilgari ular `total` ga
    // kirardi-yu, hidratsiyada tushib qolardi — sahifada limitdan kam
    // element chiqib, oxirgi sahifa bo'sh bo'lib qolishi mumkin edi.
    const from = `
      FROM (SELECT book_id, MAX(ts) AS ts FROM (${union}) u GROUP BY book_id) g
      JOIN books b ON b.id = g.book_id AND b."deleted_at" IS NULL
      LEFT JOIN LATERAL (
        -- Eng so'nggi ochilgan format foizi — myProgress.percent bilan
        -- ayni bir qiymat. MAX(percent) olinsa, ikki formatli kitob
        -- ro'yxatda 90% bo'yicha turib, kartada 5% ko'rsatilardi.
        SELECT percent AS pct FROM reading_progress rp
        WHERE rp."userId" = $1 AND rp."bookId" = g.book_id AND rp."deleted_at" IS NULL
        ORDER BY rp."updated_at" DESC LIMIT 1
      ) p ON true
      WHERE true ${audioFilter}`;

    const [pageRows, countRows] = await Promise.all([
      this.dataSource.query<{ book_id: string }[]>(
        `SELECT g.book_id ${from} ORDER BY ${this.orderExpression(sort)} LIMIT $2 OFFSET $3`,
        [userId, pagination.limit, pagination.skip],
      ),
      this.dataSource.query<{ total: string }[]>(`SELECT COUNT(*)::int AS total ${from}`, [userId]),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    const pageIds = pageRows.map((r) => r.book_id);
    const books = pageIds.length
      ? await this.bookRepo.find({
          where: { id: In(pageIds) },
          relations: { authors: true, editions: true },
          relationLoadStrategy: 'query',
        })
      : [];
    const byId = new Map(books.map((b) => [b.id, b]));
    const ordered = pageIds.map((id) => byId.get(id)).filter((b): b is Book => b !== undefined);
    await this.attachMyProgress(userId, ordered);
    // Mundarija ro'yxatlarda qaytmaydi (§3.17): `toc[].anchor` kitob
    // matnining parchalari. `GET /books/:id` da o'z joyida qoladi.
    //
    // **Tartib muhim:** `attachMyProgress` EBOOK bob sarlavhasini aynan
    // `toc` dan oladi, shuning uchun tozalash undan keyin bo'lishi kerak.
    stripTocFromList(books);

    return new PaginatedResult(ordered, total, pagination.page, pagination.limit);
  }

  /**
   * Har bir kitobga `myProgress` biriktiradi (§3.20).
   *
   * Sahifadagi barcha kitoblar uchun progress bitta so'rovda, audio
   * boblari esa yana bitta so'rovda o'qiladi — kitob boshiga alohida
   * so'rov yuborilsa, 20 elementli sahifa 40 ga yaqin so'rov bo'lardi.
   *
   * Maydon entity'ga qo'shib qo'yiladi: javob shakli qo'shimcha bo'lib
   * qolsin, eski ilova uni e'tiborsiz qoldiradi.
   */
  private async attachMyProgress(userId: string, books: Book[]): Promise<void> {
    if (books.length === 0) {
      return;
    }
    const bookIds = books.map((b) => b.id);
    const rows = await this.progressRepo.find({
      where: { userId, bookId: In(bookIds) },
      // Tartibsiz qaytsa, bir xil `updated_at` li ikki format orasida
      // tanlov so'rovdan so'rovga o'zgarib, karta goh 5%, goh 90%
      // ko'rsatardi.
      order: { updatedAt: 'DESC', percent: 'DESC' },
    });
    if (rows.length === 0) {
      for (const book of books) {
        Object.assign(book, { myProgress: emptyProgress() });
      }
      return;
    }

    const byBook = new Map<string, ReadingProgress[]>();
    for (const row of rows) {
      byBook.set(row.bookId, [...(byBook.get(row.bookId) ?? []), row]);
    }
    const chapters = await this.audioChaptersFor([...byBook.keys()]);

    for (const book of books) {
      const own = byBook.get(book.id) ?? [];
      Object.assign(book, {
        myProgress: own.length
          ? this.buildMyProgress(book, own, chapters.get(book.id) ?? [])
          : emptyProgress(),
      });
    }
  }

  /** Bitta kitobning `myProgress` i. */
  private buildMyProgress(
    book: Book,
    rows: ReadingProgress[],
    chapters: AudioChapter[],
  ): MyProgressDto {
    // Oxirgi ochilgan format — `percent` va `chapterTitle` shundan.
    // Qatorlar `updatedAt DESC, percent DESC` bo'yicha kelgan, shuning
    // uchun birinchisi — aniq va takrorlanadigan tanlov.
    const last = rows[0];
    // Tugatilganlik **istalgan formatdan** olinadi: audioni tinglab
    // tugatgan odam uchun kitob tugatilgan hisoblanadi.
    const finishedEver = rows.some((r) => r.finishedAt !== null);
    // **Qayta o'qish `IN_PROGRESS` ga qaytaradi** (mobil feedback #27).
    // Ilgari bir marta tugatilgan kitob abadiy `FINISHED` qolardi,
    // natijada qayta o'qilayotgan kitob "Hozir o'qilyapti" tabida
    // `FINISHED` bo'lib ko'rinar va ilova uni shu tabdan chiqarib
    // tashlardi — ya'ni kitob yo'qolib qolardi.
    //
    // "Mening javonim" ro'yxati `finishedAt` ga tayanadi, `status` ga
    // emas, shuning uchun tugatilganlik belgisi saqlanadi.
    // Shart **har bir qator bo'yicha**, faqat eng yangisi bo'yicha
    // emas: "Hozir o'qilyapti" tabining SQL sharti ham shunday
    // (`percent > 0 AND percent < 100`, istalgan qator). Aks holda
    // audioni yarmida qoldirib e-kitobni tugatgan odamda eng yangi
    // qator 100% bo'lar, `status` `FINISHED` chiqar — kitob esa
    // tabda turardi, ya'ni #27 ning aynan o'zi qaytib kelardi.
    const rereading = rows.some((row) => row.percent > 0 && row.percent < 100);

    const extras =
      last.format === BookFormat.AUDIO
        ? this.audioExtras(last, chapters)
        : this.ebookExtras(last, book);

    return {
      percent: last.percent,
      status:
        finishedEver && !rereading
          ? BookProgressStatus.FINISHED
          : last.percent > 0
            ? BookProgressStatus.IN_PROGRESS
            : BookProgressStatus.NOT_STARTED,
      lastFormat: last.format,
      chapterTitle: this.chapterTitleOf(book, last, chapters),
      remainingMinutes: extras.remainingMinutes ?? null,
      lastOpenedAt: last.updatedAt,
    };
  }

  /**
   * Joriy bob sarlavhasi. AUDIO — bob faylining nomi, EBOOK —
   * mundarijadagi element. Bob raqami yo'q yoki topilmasa `null`.
   */
  private chapterTitleOf(
    book: Book,
    progress: ReadingProgress,
    chapters: AudioChapter[],
  ): string | null {
    if (progress.chapterIndex === null) {
      return null;
    }
    if (progress.format === BookFormat.AUDIO) {
      // Egalik tekshirilmaydi: audio bob nomlari §3.17 bo'yicha ochiq —
      // `GET /books/:id/chapters` ularni tokensiz ham beradi. Bu yerda
      // yashirish faqat ikki endpointni bir-biriga zid qilib, har
      // sahifada keraksiz `resolveAccess` chaqiruvlarini qo'shardi.
      //
      // Lekin nashr qilinmagan kitob istisno: ochiq endpoint unga `404`
      // beradi. `PUT /books/:id/progress` da kitob holati tekshirilmaydi,
      // ya'ni DRAFT kitobga progress yozib qo'yib, uning bob nomlarini
      // shu yerdan o'qib olish mumkin bo'lardi — ochiq endpoint esa buni
      // rad etardi.
      if (book.status !== BookStatus.PUBLISHED) {
        return null;
      }
      const title = chapters.find((c) => c.order === progress.chapterIndex)?.title;
      // So'rov tili (`?lang=` / `x-lang`) — loyihadagi boshqa joylar kabi.
      return title ? localize(title, currentLang()) : null;
    }
    const toc = book.editions?.find((e) => e.format === BookFormat.EBOOK)?.toc;
    return toc?.[progress.chapterIndex]?.title ?? null;
  }

  /** Kutubxona tablari ustidagi sonlar (§3.20). */
  async counts(userId: string): Promise<LibraryCountsDto> {
    const tabs = [
      LibraryTab.ALL,
      LibraryTab.NOW_READING,
      LibraryTab.AUDIO,
      LibraryTab.SAVED,
      LibraryTab.PURCHASED,
      LibraryTab.FINISHED,
    ] as const;

    // Har tab uchun ro'yxat so'rovining aynan o'sha hisoblash qismi —
    // son bilan ro'yxat bir-biriga mos kelsin.
    const values = await Promise.all(tabs.map((tab) => this.countForTab(userId, tab)));
    return Object.fromEntries(
      tabs.map((tab, i) => [tab, values[i]]),
    ) as unknown as LibraryCountsDto;
  }

  private async countForTab(userId: string, tab: LibraryTab): Promise<number> {
    const union = this.tabSources(tab).join(' UNION ALL ');
    const rows = await this.dataSource.query<{ total: string }[]>(
      `SELECT COUNT(*)::int AS total
       FROM (SELECT book_id FROM (${union}) u GROUP BY book_id) g
       JOIN books b ON b.id = g.book_id AND b."deleted_at" IS NULL
       WHERE true ${this.audioOnlyFilter(tab)}`,
      [userId],
    );
    return Number(rows[0]?.total ?? 0);
  }

  /**
   * Davom ettirish vidjeti (§3.18).
   *
   * Javobning mavjud shakli **o'zgarmaydi** — `{ book, progress }` o'z
   * joyida qoladi, chunki do'kondagi v1 ilova va v2 ning Asosiy sahifasi
   * aynan shuni o'qiydi; unga faqat yangi maydonlar qo'shiladi.
   *
   * `format` berilsa — shu formatda progressi eng yangi bitta kitob
   * (Asosiy sahifadagi "O'QILYAPTI" va "TINGLANYAPTI" kartalari alohida
   * kitob ko'rsatishi mumkin).
   */
  async continueReading(userId: string, format?: BookFormat): Promise<ContinueDto | null> {
    const latest = await this.progressRepo.findOne({
      // Tugatilgan yozuv **so'rovda** chiqarib tashlanadi, keyin emas.
      // Keyin filtrlansa, `?format=AUDIO` da kecha tugatilgan bitta kitob
      // butun "TINGLANYAPTI" kartasini o'chirib qo'yardi — qolgan beshta
      // yarim eshitilgan kitob bo'lsa ham.
      // `book.status` shartsiz qolsa, nashr qilinmagan kitob ham chiqardi:
      // `upsertProgress` bookId'ni tekshirmaydi, ya'ni istalgan
      // foydalanuvchi qoralama kitobga progress yozib, uni shu yerdan
      // (mundarijasi bilan) o'qib olardi. Filtr so'rovda — shunda
      // qoralama o'rniga keyingi o'qilayotgan kitob ko'rinadi.
      where: {
        userId,
        percent: LessThan(100),
        // Tugatilgan kitob "davom ettirish" kartasida ham chiqmasligi
        // kerak: chegara 95% bo'lgani uchun `percent` 100 ga yetmaydi,
        // lekin kitob tugagan (#27).
        finishedAt: IsNull(),
        book: { status: BookStatus.PUBLISHED },
        ...(format ? { format } : {}),
      },
      order: { updatedAt: 'DESC' },
      // `editions` ham kerak: ilova kitob ikki formatli ekanini shundan
      // biladi, aks holda har kitobga qo'shimcha `GET /books/:id` qilardi.
      relations: { book: { authors: true, editions: true } },
    });
    // Kitob soft-delete qilingan bo'lsa bog'lanish `null` keladi (progress
    // qatori esa qoladi — soft-delete kaskad emas). Davom ettiradigan narsa
    // yo'q; busiz boyitish `null` ustida yiqilib, 500 berardi.
    if (!latest?.book) {
      return null;
    }

    // Shu kitob bo'yicha ikkala format progressi — "Qanday davom etamiz?"
    // oynasi ikkalasini yonma-yon ko'rsatadi.
    const all = await this.progressRepo.find({ where: { userId, bookId: latest.bookId } });
    const byFormat = new Map(all.map((p) => [p.format, p]));
    const chapters = byFormat.has(BookFormat.AUDIO) ? await this.audioChapters(latest.bookId) : [];

    // Mundarija ro'yxat javoblarida yuborilmaydi (anchor'lar kitob matni
    // parchasini saqlaydi) — "davom ettirish" kartasi ham ro'yxat.
    stripTocFromList([latest.book]);

    return {
      book: latest.book,
      progress: ProgressDto.from(latest),
      lastFormat: latest.format,
      lastOpenedAt: latest.updatedAt,
      ebookProgress: this.detailFor(byFormat.get(BookFormat.EBOOK), latest.book, chapters),
      audioProgress: this.detailFor(byFormat.get(BookFormat.AUDIO), latest.book, chapters),
    };
  }

  /** Progressni server hisoblagan qo'shimchalar bilan boyitadi. */
  private detailFor(
    progress: ReadingProgress | undefined,
    book: Book,
    chapters: AudioChapter[],
  ): ProgressDetailDto | null {
    if (!progress) {
      return null;
    }
    const base = ProgressDto.from(progress) as ProgressDetailDto;
    return progress.format === BookFormat.AUDIO
      ? Object.assign(base, this.audioExtras(progress, chapters))
      : Object.assign(base, this.ebookExtras(progress, book));
  }

  /**
   * AUDIO qo'shimchalari. Qolgan vaqt aniq hisoblanadi:
   * `(joriy bob qoldig'i) + (keyingi boblar yig'indisi)`.
   */
  private audioExtras(
    progress: ReadingProgress,
    chapters: AudioChapter[],
  ): Partial<ProgressDetailDto> {
    const index = progress.chapterIndex;
    const current = index === null ? undefined : chapters.find((c) => c.order === index);
    const after =
      index === null
        ? 0
        : chapters.filter((c) => c.order > index).reduce((sum, c) => sum + c.durationSeconds, 0);

    // `chapterIndex` bo'lmasa (eski ilova) joriy bobni bilmaymiz — qolgan
    // vaqtni taxmin qilish o'rniga `null` qaytaramiz.
    const remainingSeconds = current
      ? Math.max(current.durationSeconds - progress.position, 0) + after
      : null;

    return {
      remainingSeconds,
      remainingMinutes: remainingSeconds === null ? null : Math.ceil(remainingSeconds / 60),
      printPageTotal: null,
      chapterDurationSeconds: current?.durationSeconds ?? null,
      // **Hozircha doim bo'sh.** Bob tugatilganini aniqlaydigan yagona
      // manba — `CH:{userId}:{editionId}:{chapterIndex}` jurnali, u esa
      // 5-bosqichda (gamifikatsiya) paydo bo'ladi. "Joriy bobdan
      // oldingilari eshitilgan" deb taxmin qilish ikki tomonga ham xato:
      // 8-bobni namuna uchun ochgan odamga ilova yettita "Tinglangan ✓"
      // ko'rsatardi, 1-bobga qaytgan odam esa qolganlarini yo'qotardi.
      // Ma'lumot yo'qligini bildirish — yolg'on ma'lumotdan yaxshiroq.
      completedChapters: [],
    };
  }

  /**
   * EBOOK qo'shimchalari. Aniq vaqt yo'q, shuning uchun sahifalar sonidan
   * taxmin qilinadi (§3.18: `pageCount × 1.2`).
   */
  private ebookExtras(progress: ReadingProgress, book: Book): Partial<ProgressDetailDto> {
    const pageCount = book.editions?.find((e) => e.format === BookFormat.EBOOK)?.pageCount ?? null;
    const remainingMinutes =
      pageCount === null
        ? null
        : Math.ceil(pageCount * MINUTES_PER_PAGE * (1 - progress.percent / 100));

    return {
      remainingSeconds: null,
      remainingMinutes,
      printPageTotal: pageCount,
      chapterDurationSeconds: null,
      completedChapters: [],
    };
  }

  // ── Saved (wishlist) ────────────────────────────────────────────

  /** Kitobni saqlash (wishlist) — allaqachon bo'lsa jim o'tadi (idempotent). */
  async save(userId: string, bookId: string): Promise<void> {
    const book = await this.bookRepo.findOne({ where: { id: bookId } });
    if (!book || book.status !== BookStatus.PUBLISHED) {
      throw new NotFoundException('library.book_not_found');
    }
    const exists = await this.savedRepo.findOne({ where: { userId, bookId } });
    if (!exists) {
      await this.savedRepo.save(this.savedRepo.create({ userId, bookId }));
    }
  }

  /** Saqlangandan olib tashlash (idempotent). */
  async unsave(userId: string, bookId: string): Promise<void> {
    await this.savedRepo.delete({ userId, bookId });
  }

  // ── Progress ────────────────────────────────────────────────────

  /**
   * Progressni yangilash (upsert) — ilova davriy yuboradi.
   *
   * Uch qoida (§3.18):
   * 1. **Eng yangi `clientUpdatedAt` yutadi.** Oflayn ishlagan qurilma kech
   *    ulanib, boshqa qurilmaning yangiroq joyini bosib ketmasin. Eski
   *    yozuv kelsa javob baribir 200 — ichida joriy (yangiroq) progress.
   * 2. **AUDIO foizini server hisoblaydi.** Ilova bob ichidagi foizni
   *    yuboradi, kitob foizini emas — unga ishonilsa 1-bobning 95% i
   *    "kitob tugatildi" bo'lib ketardi.
   * 3. **`finishedAt` bir marta qo'yiladi va tozalanmaydi.** Qayta o'qishda
   *    foiz pasaysa ham "Tugatildi" holati va sharh huquqi saqlanadi.
   */
  async upsertProgress(
    userId: string,
    bookId: string,
    dto: UpsertProgressDto,
  ): Promise<ProgressDto> {
    const progress =
      (await this.progressRepo.findOne({
        where: { userId, bookId, format: dto.format },
      })) ?? this.progressRepo.create({ userId, bookId, format: dto.format });

    const writtenAt = await this.resolveClientTime(dto.clientUpdatedAt);
    if (progress.clientUpdatedAt && writtenAt < progress.clientUpdatedAt) {
      // Eskiroq yozuv — saqlanmaydi, lekin xato ham emas (oflayn sinxron).
      return ProgressDto.from(progress);
    }

    const { percent, chapterVerified } = await this.resolveBookPercent(bookId, dto);

    progress.position = dto.position;
    progress.percent = percent;
    progress.chapterIndex = dto.chapterIndex ?? progress.chapterIndex;
    progress.printPage = dto.printPage ?? progress.printPage;
    progress.clientUpdatedAt = writtenAt;
    progress.deviceId = dto.deviceId ?? progress.deviceId;

    if (
      !progress.finishedAt &&
      (await this.countsAsFinished(bookId, percent, dto, chapterVerified))
    ) {
      progress.finishedAt = new Date();
    }

    await this.progressRepo.save(progress);
    return ProgressDto.from(progress);
  }

  /**
   * Qurilma vaqtini qabul qiladi.
   *
   * **Hech qachon kelajak vaqt saqlanmaydi.** Ruxsat etilgan farq faqat
   * qurilma qiymatiga *ishonish* uchun ishlatiladi, uni ustunga yozish
   * uchun emas: bir necha daqiqa oldinda ketgan soat bazaga kelajak vaqtni
   * yozsa, shundan keyingi barcha yozuvlar (boshqa qurilmalardan ham,
   * `clientUpdatedAt` yubormaydigan eski ilovadan ham) "eski" sanalib jim
   * tashlanardi — odam o'qiydi, joyi saqlanmaydi.
   *
   * Juda orqada qolgan soat ham qabul qilinmaydi: aks holda sanasi
   * adashgan qurilma hech qachon o'z progressini yoza olmas edi.
   */
  private async resolveClientTime(clientUpdatedAt?: string): Promise<Date> {
    const now = new Date();
    if (!clientUpdatedAt) {
      return now;
    }
    const claimed = new Date(clientUpdatedAt);
    if (Number.isNaN(claimed.getTime())) {
      return now;
    }
    const skewMs = (await this.rules.maxClockSkewMinutes()) * 60_000;
    const tooFarAhead = claimed.getTime() > now.getTime() + skewMs;
    const tooFarBehind = claimed.getTime() < now.getTime() - MAX_OFFLINE_AGE_MS;
    if (tooFarAhead || tooFarBehind) {
      return now;
    }
    // Ishonchli, lekin baribir kelajakka chiqmaydi.
    return claimed.getTime() > now.getTime() ? now : claimed;
  }

  /**
   * Kitob bo'yicha foiz va bob raqami **haqiqiy ekanligi**.
   *
   * EBOOK uchun ilova yuborgani olinadi (u butun kitob foizini biladi).
   * AUDIO uchun boblar davomiyligidan hisoblanadi:
   * `(oldingi boblar + position) / jami × 100`.
   *
   * `chapterVerified` — bob kitobning haqiqiy boblari ichida topildimi.
   * Bu muhim: mavjud bo'lmagan katta raqam (`chapterIndex: 999999`)
   * "oldingi boblar" yig'indisini jamiga tenglashtirib, foizni 100 qilib
   * yuborardi va `finishedAt` ni abadiy qo'yib ketardi. Topilmagan bob —
   * ishonchsiz yozuv: foiz ilovanikicha saqlanadi, lekin kitob tugatilgan
   * deb belgilanmaydi.
   */
  private async resolveBookPercent(
    bookId: string,
    dto: UpsertProgressDto,
  ): Promise<{ percent: number; chapterVerified: boolean }> {
    // Ustun `numeric(5,2)` — ilova yuborgan qiymat ham shu aniqlikka
    // keltiriladi, aks holda baza o'zi yaxlitlab, javobda boshqa son
    // qaytar edi.
    const reported = roundPercent(dto.percent);
    if (dto.format !== BookFormat.AUDIO || dto.chapterIndex === undefined) {
      return { percent: reported, chapterVerified: false };
    }
    const chapters = await this.audioChapters(bookId);
    const total = chapters.reduce((sum, c) => sum + c.durationSeconds, 0);
    const current = chapters.find((c) => c.order === dto.chapterIndex);
    if (total <= 0 || !current) {
      return { percent: reported, chapterVerified: false };
    }
    const before = chapters
      .filter((c) => c.order < dto.chapterIndex!)
      .reduce((sum, c) => sum + c.durationSeconds, 0);
    // Pozitsiya bob davomiyligidan oshmasin — aks holda bitta bobni uzoq
    // "tinglab" butun kitobni tugatilgan qilib qo'yish mumkin edi.
    const withinChapter = Math.min(dto.position, current.durationSeconds);
    const elapsed = Math.min(before + withinChapter, total);
    return { percent: roundPercent((elapsed / total) * 100), chapterVerified: true };
  }

  /**
   * Kitobning audio boblari (`order` va davomiyligi). Davomiyligi
   * noma'lum boblar 0 deb olinadi — ular foizni buzadi, lekin yo'qligidan
   * ko'ra yaxshiroq.
   */
  /** Bir nechta kitobning audio boblari — bitta so'rovda. */
  private async audioChaptersFor(bookIds: string[]): Promise<Map<string, AudioChapter[]>> {
    const result = new Map<string, AudioChapter[]>();
    if (bookIds.length === 0) {
      return result;
    }
    const assets = await this.assetRepo.find({
      where: {
        kind: AssetKind.CONTENT,
        // `READY` — ochiq `GET /books/:id/chapters` bilan bir xil shart.
        // Shusiz hali chiqmagan bobning nomi kutubxona kartasida
        // ko'rinib, ochiq endpointda esa yo'q bo'lardi.
        status: AssetStatus.READY,
        edition: { bookId: In(bookIds), format: BookFormat.AUDIO },
      },
      relations: { edition: true },
      // Aniq `select`: shusiz butun qator (o'ralgan DEK, `kekId`, R2 kaliti)
      // xotiraga yuklanadi. Bitta kitoblik variantda ham shunday.
      select: {
        id: true,
        order: true,
        durationSeconds: true,
        title: true,
        edition: { id: true, bookId: true },
      },
      order: { order: 'ASC' },
    });
    for (const asset of assets) {
      const bookId = asset.edition.bookId;
      result.set(bookId, [
        ...(result.get(bookId) ?? []),
        { order: asset.order, durationSeconds: asset.durationSeconds ?? 0, title: asset.title },
      ]);
    }
    return result;
  }

  /**
   * Bitta kitobning audio boblari — **foiz hisobi uchun**.
   *
   * Bu yerda `status` ataylab filtrlanmaydi (sarlavha so'rovidan farqli):
   * hali tayyor bo'lmagan boblar ham kitobning umumiy davomiyligiga
   * kiradi. Aks holda ketma-ket chiqadigan audiokitobda chiqqan boblarni
   * tinglab bo'lgan odam 100% ga yetib, `finishedAt` ni abadiy olib
   * qo'yardi — kitob esa hali tugamagan.
   */
  private async audioChapters(bookId: string): Promise<AudioChapter[]> {
    const assets = await this.assetRepo.find({
      where: {
        kind: AssetKind.CONTENT,
        edition: { bookId, format: BookFormat.AUDIO },
      },
      relations: { edition: true },
      select: { id: true, order: true, durationSeconds: true },
      order: { order: 'ASC' },
    });
    return assets.map((a) => ({ order: a.order, durationSeconds: a.durationSeconds ?? 0 }));
  }

  /**
   * Shu yozuv kitobni tugatilgan deb belgilaydimi.
   *
   * AUDIO uchun foiz server tomonidan, **haqiqiy bob** asosida
   * hisoblangan bo'lishi shart. `chapterIndex` kelmasa (eski ilova) yoki
   * kitobda bunday bob bo'lmasa — yo'q: ikkala holatda ham saqlangan foiz
   * ilovanikidan olingan, ya'ni 1-bobning 95% i butun kitob deb
   * hisoblanib ketardi (§3.18).
   *
   * `finishedAt` tozalanmaydi, shuning uchun bu yerda shubha bo'lsa —
   * qo'ymaslik tarafini tanlaymiz.
   */
  private async countsAsFinished(
    bookId: string,
    percent: number,
    dto: UpsertProgressDto,
    chapterVerified: boolean,
  ): Promise<boolean> {
    if (percent < (await this.rules.completionPercent())) {
      return false;
    }
    if (dto.format !== BookFormat.AUDIO || chapterVerified) {
      return true;
    }
    // Cheklov **ko'p bobli** audio uchun (§3.18): bitta fayldan iborat
    // kitobda ilova yuborgan foiz allaqachon butun kitob foizi, shuning
    // uchun uni tugatilgan deb hisoblash to'g'ri.
    //
    // Aynan `=== 1`: bo'sh ro'yxat "bitta bob" emas, kitob tuzilmasi
    // noma'lum degani (boblar hali yuklanmagan yoki o'chirilgan) — bunday
    // holatda tozalanmaydigan `finishedAt` ni qo'yib bo'lmaydi.
    return (await this.audioChapters(bookId)).length === 1;
  }

  /** Kitob bo'yicha progresslarim (audio + e-kitob). */
  async getProgress(userId: string, bookId: string): Promise<ProgressDto[]> {
    const items = await this.progressRepo.find({ where: { userId, bookId } });
    return items.map((p) => ProgressDto.from(p));
  }

  /**
   * Foydalanuvchi kitobni o'qib/eshitib tugatganmi. Sharh qoldirishdan
   * oldin tekshiriladi.
   *
   * Ikki shart (§3.20): biror formatda joriy progress chegaraga yetgan,
   * **yoki** `finishedAt` qo'yilgan. Ikkinchisi muhim — qayta o'qishni
   * boshlagan odam foizi pasayganda sharh huquqini yo'qotmasin.
   *
   * `chapterIndex` siz AUDIO yozuvi foiz bo'yicha hisoblanmaydi: u bob
   * foizi, ya'ni 12 bobli kitobning 1-bobidagi 96% sharh huquqini
   * bermasligi kerak (§3.18). `finishedAt` shoxi esa shartsiz — u
   * allaqachon shu qoidadan o'tib qo'yilgan.
   */
  async hasCompletedReading(userId: string, bookId: string): Promise<boolean> {
    const threshold = await this.rules.completionPercent();
    const reached = MoreThanOrEqual(threshold);
    const count = await this.progressRepo.count({
      where: [
        { userId, bookId, format: Not(BookFormat.AUDIO), percent: reached },
        { userId, bookId, format: BookFormat.AUDIO, chapterIndex: Not(IsNull()), percent: reached },
        { userId, bookId, finishedAt: Not(IsNull()) },
      ],
    });
    return count > 0;
  }

  // ── Bookmark ────────────────────────────────────────────────────

  /**
   * Xatcho'p qo'shadi — `clientId` berilgan bo'lsa **idempotent**
   * (mobil feedback #13).
   *
   * Kalitni ilova beradi, server **joy bo'yicha taxmin qilmaydi**:
   * AUDIO da `position` bob ichidagi sekund (turli boblarda bir
   * xil qiymat uchraydi), EBOOK da esa qurilma sahifasi — ya'ni
   * joy bo'yicha dedup turli boblardagi yoki turli qurilmalardagi
   * xatcho'plarni bir-birining ustiga yozib yuborardi.
   *
   * `clientId` siz — avvalgi xulq (dedup yo'q), eski ilova
   * o'zgarishsiz ishlaydi (§3.27).
   */
  async addBookmark(userId: string, bookId: string, dto: CreateBookmarkDto): Promise<BookmarkDto> {
    const existing = dto.clientId
      ? await this.bookmarkRepo.findOne({ where: { userId, clientId: dto.clientId } })
      : null;

    if (existing) {
      return BookmarkDto.from(await this.bookmarkRepo.save(this.applyBookmark(existing, dto)));
    }

    // Yangi yozuvda ixtiyoriy maydonlar **`null` bilan** boshlanadi:
    // javobda ular har doim bor (§3.27), `undefined` esa
    // shartnomani buzardi. "Faqat berilganini yoz" qoidasi
    // yangilashga tegishli, yaratishga emas.
    const created = this.applyBookmark(
      this.bookmarkRepo.create({
        userId,
        bookId,
        clientId: dto.clientId ?? null,
        note: null,
        chapterIndex: null,
        percent: null,
        locator: null,
      }),
      dto,
    );

    try {
      return BookmarkDto.from(await this.bookmarkRepo.save(created));
    } catch (error) {
      // "O'qib-keyin-yozish" musobaqasi: bir vaqtda kelgan ikkinchi
      // so'rov ham bo'sh natija ko'rgan bo'lishi mumkin. Qisman
      // unikal indeks (`UQ_bookmarks_user_client`) ikkinchisini rad
      // etadi — unda birinchisi qaytariladi, xato emas.
      if (!dto.clientId || !isUniqueViolation(error)) {
        throw error;
      }
      const raced = await this.bookmarkRepo.findOne({
        where: { userId, clientId: dto.clientId },
      });
      if (!raced) {
        throw error;
      }
      return BookmarkDto.from(raced);
    }
  }

  /**
   * DTO maydonlarini xatcho'pga qo'llaydi.
   *
   * **Faqat yuborilgan maydonlar** yoziladi: aks holda o'sha
   * `clientId` bilan kelgan qisqa so'rov (masalan izohsiz "shu
   * joyni belgila") eski izoh va `locator` ni o'chirib tashlardi.
   * Mavjud yozuvda yuklangan entity ustiga yoziladi, shuning uchun
   * `createdAt` ham joyida qoladi.
   */
  private applyBookmark(bookmark: Bookmark, dto: CreateBookmarkDto): Bookmark {
    bookmark.format = dto.format;
    bookmark.position = dto.position;
    if (dto.note !== undefined) bookmark.note = dto.note;
    if (dto.chapterIndex !== undefined) bookmark.chapterIndex = dto.chapterIndex;
    if (dto.percent !== undefined) bookmark.percent = dto.percent;
    // Shartnoma: server `locator` ni o'zgartirmay saqlaydi (§3.27).
    if (dto.locator !== undefined) bookmark.locator = dto.locator;
    return bookmark;
  }

  async listBookmarks(userId: string, bookId: string): Promise<BookmarkDto[]> {
    const items = await this.bookmarkRepo.find({
      where: { userId, bookId },
      // AUDIO da `position` — **bob ichidagi** soniya, butun kitob
      // offseti emas (§3.27). Faqat `position` bo'yicha tartiblansa,
      // 5-bobning 10-soniyasi 1-bobning 400-soniyasidan oldin chiqardi.
      // `chapterIndex` yo'q eski yozuvlar avvalgidek birinchi guruhda.
      order: { chapterIndex: { direction: 'ASC', nulls: 'FIRST' }, position: 'ASC' },
    });
    return items.map((b) => BookmarkDto.from(b));
  }

  async removeBookmark(userId: string, id: string): Promise<void> {
    const bookmark = await this.bookmarkRepo.findOne({ where: { id, userId } });
    if (!bookmark) {
      throw new NotFoundException('library.bookmark_not_found');
    }
    await this.bookmarkRepo.remove(bookmark);
  }

  // ── Yordamchilar ────────────────────────────────────────────────

  /**
   * Tab uchun manba SQL bo'laklari — har biri `(book_id, ts)` qaytaradi
   * (`$1` = userId). `ts` — manbadagi faollik vaqti (tartiblash uchun).
   * Identifikatorlar TypeORM ustun nomlariga mos (camelCase quoted).
   */
  private tabSources(tab: LibraryTab): string[] {
    const saved = `SELECT "bookId" AS book_id, "created_at" AS ts FROM saved_books WHERE "userId" = $1 AND "deleted_at" IS NULL`;
    const purchased = `SELECT "bookId" AS book_id, "paidAt" AS ts FROM purchases WHERE "userId" = $1 AND status = '${PurchaseStatus.PAID}' AND "deleted_at" IS NULL`;
    const downloaded = `SELECT "bookId" AS book_id, "lastIssuedAt" AS ts FROM licenses WHERE "userId" = $1 AND "deleted_at" IS NULL`;
    // `finishedAt IS NULL` **shart**: kitob 100% da emas, `BOOK_FINISHED`
    // chegarasida (95%) tugatilgan hisoblanadi — ya'ni `finishedAt`
    // qo'yiladi, `percent` esa 95–99 bo'lib qoladi. Faqat `percent < 100`
    // ga qarasak, tugatilgan kitob "Mening javonim" da ham, "Hozir
    // o'qilyapti" da ham turardi va foydalanuvchi "tugatdim-u, nega
    // hali o'qilyaptida?" deb so'rardi (mobil E2E, #27).
    const reading = `SELECT "bookId" AS book_id, "updated_at" AS ts FROM reading_progress WHERE "userId" = $1 AND percent > 0 AND percent < 100 AND "finishedAt" IS NULL AND "deleted_at" IS NULL`;
    // "Mening javonim": tugatilgan vaqt bo'yicha, eng yangisi birinchi.
    const finished = `SELECT "bookId" AS book_id, "finishedAt" AS ts FROM reading_progress WHERE "userId" = $1 AND "finishedAt" IS NOT NULL AND "deleted_at" IS NULL`;

    switch (tab) {
      case LibraryTab.SAVED:
        return [saved];
      case LibraryTab.PURCHASED:
        return [purchased];
      case LibraryTab.DOWNLOADED:
        return [downloaded];
      case LibraryTab.NOW_READING:
        return [reading];
      case LibraryTab.FINISHED:
        return [finished];
      // AUDIO — "Barchasi" to'plami, audio nashri bor kitoblar bilan
      // cheklangan (`audioOnlyFilter`), alohida manba emas.
      case LibraryTab.AUDIO:
      case LibraryTab.ALL:
      default:
        // `finished` ham kiradi: `reading` manbasi `percent < 100` bilan
        // cheklangani uchun oxirigacha o'qilgan kitob "Barchasi" dan
        // g'oyib bo'lardi — tugatganlik mukofoti sifatida. Bu qo'shimcha,
        // ya'ni §3.20 ning "ALL ni o'zgartirmaymiz" qarorini buzmaydi:
        // hech narsa olib tashlanmaydi, ALL endi FINISHED ning ustto'plami
        // (§3.20 namunasidagi `{ALL: 9, …, FINISHED: 2}` ham shunday).
        return [saved, purchased, downloaded, reading, finished];
    }
  }

  /**
   * `AUDIO` tabi uchun qo'shimcha shart. Alohida manba qilib bo'lmaydi:
   * tab "audio kitoblarim" degani, ya'ni kutubxonadagi (saqlangan,
   * sotib olingan, o'qilayotgan) kitoblardan audio nashri borlari.
   */
  private audioOnlyFilter(tab: LibraryTab): string {
    return tab === LibraryTab.AUDIO
      ? `AND EXISTS (SELECT 1 FROM book_editions e
                     WHERE e."bookId" = g.book_id AND e.format = '${BookFormat.AUDIO}'
                       AND e."deleted_at" IS NULL)`
      : '';
  }

  /** `sort` uchun `ORDER BY` ifodasi. Foydalanuvchi matni SQL'ga tushmaydi. */
  private orderExpression(sort: LibrarySort): string {
    // Oxiridagi `g.book_id` — unikal ikkinchi kalit. Usiz teng qiymatli
    // qatorlar (bir xil nom, bir xil foiz yoki `ts IS NULL` to'plami)
    // sahifalar orasida o'rin almashib, bitta kitob ikki marta chiqib,
    // boshqasi umuman tushib qolishi mumkin edi.
    const stable = ', g.book_id ASC';
    switch (sort) {
      case LibrarySort.TITLE:
        // Lokalizatsiya jsonb — o'zbekcha nom bo'yicha.
        return `b.title->>'uz' ASC NULLS LAST${stable}`;
      case LibrarySort.PROGRESS:
        return `COALESCE(p.pct, 0) DESC, g.ts DESC NULLS LAST${stable}`;
      case LibrarySort.RECENT:
      default:
        return `g.ts DESC NULLS LAST${stable}`;
    }
  }
}

/**
 * Postgres unikal indeks buzilishi (`23505`).
 *
 * TypeORM xatoni o'rab berishi mumkin, shuning uchun `driverError`
 * ham qaraladi (`users.service.ts` dagi naqsh).
 */
function isUniqueViolation(error: unknown): boolean {
  const candidate = error as { code?: string; driverError?: { code?: string } } | null;
  return candidate?.code === '23505' || candidate?.driverError?.code === '23505';
}
