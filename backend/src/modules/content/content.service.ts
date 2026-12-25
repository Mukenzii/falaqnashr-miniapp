import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import { MAX_AUDIO_BYTES, MAX_EBOOK_BYTES, MAX_PREVIEW_BYTES, StorageService } from '@storage';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { Book } from '@modules/catalog/books/book.entity';
import { LocalizedTextDto } from '@common/localization';
import { BookChaptersDto } from './dto/chapters.dto';
import { CryptoService } from './crypto/crypto.service';
import { ChapterMapService } from '@modules/catalog/books/chapter-map.service';
import { BookV2ProjectionService } from '@modules/catalog/books/book-v2-projection.service';
import { DOC_MIME, DOCX_MIME, WORD_MAX_BYTES } from './docx/docx-convert.service';
import { EncryptedAsset } from './encrypted-asset.entity';
import { AssetKind } from './asset-kind.enum';
import { AssetStatus } from './asset-status.enum';
import { CONTENT_QUEUE, ENCRYPT_JOB, EncryptJobData } from './content.constants';
import { RequestUploadDto } from './dto/request-upload.dto';
import { AssetDto, PreviewDeliveryDto, UploadUrlDto } from './dto/asset.dto';
import { TocDto, UpdateTocDto } from './dto/toc.dto';

/** Format bo'yicha ruxsat etilgan MIME → fayl kengaytmasi. */
const AUDIO_MIME: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
};
const EBOOK_MIME: Record<string, string> = {
  'application/epub+zip': 'epub',
  'application/pdf': 'pdf',
  // Word — worker avtomat EPUB'ga o'giradi (docx/docx-convert.service.ts).
  [DOC_MIME]: 'doc',
  [DOCX_MIME]: 'docx',
};

@Injectable()
export class ContentService {
  private readonly uploadTtl: number;
  private readonly previewTtl: number;

  constructor(
    @InjectRepository(EncryptedAsset)
    private readonly assetRepo: Repository<EncryptedAsset>,
    @InjectRepository(BookEdition)
    private readonly editionRepo: Repository<BookEdition>,
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    @InjectQueue(CONTENT_QUEUE)
    private readonly queue: Queue<EncryptJobData>,
    private readonly storage: StorageService,
    private readonly crypto: CryptoService,
    private readonly chapterMap: ChapterMapService,
    private readonly v2Projection: BookV2ProjectionService,
    config: ConfigService,
  ) {
    this.uploadTtl = config.get<number>('content.uploadUrlTtl') ?? 3600;
    this.previewTtl = config.get<number>('content.previewUrlTtl') ?? 600;
  }

  /**
   * Presigned PUT URL beradi — admin faylni to'g'ridan-to'g'ri R2'ga (xom
   * `raw/` prefiks) yuklaydi. Server faylni ushlab turmaydi.
   */
  async requestUpload(editionId: string, dto: RequestUploadDto): Promise<UploadUrlDto> {
    const edition = await this.requireEdition(editionId);
    this.ensureReady();

    const ext = this.resolveExt(edition.format, dto.mime);
    const maxBytes = this.maxBytes(edition.format, dto.kind, dto.mime);
    if (dto.sizeBytes > maxBytes) {
      throw new BadRequestException('content.file_too_large');
    }

    // PREVIEW doim bitta (order 0); CONTENT audio bob bo'lib yuklanishi mumkin.
    const order = dto.kind === AssetKind.PREVIEW ? 0 : (dto.order ?? 0);
    const asset =
      (await this.assetRepo.findOne({
        where: { editionId, kind: dto.kind, order },
      })) ?? this.assetRepo.create({ editionId, kind: dto.kind, order });

    asset.order = order;
    if (dto.title !== undefined) asset.title = dto.title;
    asset.rawKey = this.storage.buildObjectKey(
      `raw/${editionId}/${dto.kind.toLowerCase()}_${order}`,
      ext,
    );
    asset.mime = dto.mime;
    asset.sizeBytes = dto.sizeBytes;
    asset.status = AssetStatus.AWAITING_UPLOAD;
    asset.processingError = null;
    // Oldingi yuklashning konvertatsiya natijasi yangi faylga tegishli emas.
    asset.conversion = null;
    await this.assetRepo.save(asset);

    const uploadUrl = await this.storage.presignPut(asset.rawKey, dto.mime, this.uploadTtl);
    return { assetId: asset.id, uploadUrl, expiresIn: this.uploadTtl };
  }

  /**
   * Yuklash tugaganini tasdiqlaydi va shifrlash ishini navbatga qo'yadi.
   * Xom fayl R2'da borligini HeadObject bilan tekshiradi.
   */
  async process(editionId: string, kind: AssetKind, order = 0): Promise<AssetDto> {
    const edition = await this.requireEdition(editionId);
    this.ensureReady();

    const asset = await this.requireAsset(editionId, kind, order);
    if (!asset.rawKey || asset.status !== AssetStatus.AWAITING_UPLOAD) {
      throw new BadRequestException('content.upload_not_confirmed');
    }

    const meta = await this.storage.headObject(asset.rawKey);
    if (!meta || meta.size <= 0) {
      throw new BadRequestException('content.upload_not_found');
    }

    // Haqiqiy yuklangan hajmni tekshiramiz — presigned PUT R2'da hajmni
    // cheklamaydi, admin da'vo qilgan sizeBytes'ga ishonib bo'lmaydi.
    if (meta.size > this.maxBytes(edition.format, asset.kind, asset.mime)) {
      await this.storage.deleteContent(asset.rawKey).catch(() => undefined);
      asset.rawKey = null;
      await this.assetRepo.save(asset);
      throw new BadRequestException('content.file_too_large');
    }

    asset.sizeBytes = meta.size; // haqiqiy hajm (admin bergan emas)
    asset.status = AssetStatus.PROCESSING;
    asset.processingError = null;
    await this.assetRepo.save(asset);

    await this.queue.add(
      ENCRYPT_JOB,
      { assetId: asset.id },
      { removeOnComplete: true, removeOnFail: 100 },
    );
    return AssetDto.from(asset);
  }

  /** Edition'ning barcha asset holatlari (admin). */
  async listStatus(editionId: string): Promise<AssetDto[]> {
    await this.requireEdition(editionId);
    const assets = await this.assetRepo.find({
      where: { editionId },
      order: { kind: 'ASC', order: 'ASC' },
    });
    return assets.map((asset) => AssetDto.from(asset));
  }

  /** Edition mundarijasi (admin) — draft yoki tahrirlangan. */
  async getToc(editionId: string): Promise<TocDto> {
    const edition = await this.requireEdition(editionId);
    return { toc: edition.toc ?? [] };
  }

  /** Mundarijani saqlash (admin to'liq almashtiradi). */
  async updateToc(editionId: string, dto: UpdateTocDto): Promise<TocDto> {
    const edition = await this.requireEdition(editionId);
    edition.toc = dto.toc.length ? dto.toc : null;
    await this.editionRepo.save(edition);
    return { toc: edition.toc ?? [] };
  }

  /** Preview'ni bepul/pullik holatga o'tkazadi (ciphertext qayta shifrlanmaydi). */
  async setPreviewAccess(editionId: string, locked: boolean): Promise<AssetDto> {
    await this.requireEdition(editionId);
    const asset = await this.requireAsset(editionId, AssetKind.PREVIEW);
    asset.previewLocked = locked;
    await this.assetRepo.save(asset);
    return AssetDto.from(asset);
  }

  /**
   * Ommaviy bepul preview: shifrlangan faylga signed URL + DEK (bepul bo'lgani
   * uchun kalit ochiq beriladi). Pullik qilingan bo'lsa — kalit berilmaydi.
   */
  async getPreview(bookId: string, format: BookFormat): Promise<PreviewDeliveryDto> {
    const edition = await this.editionRepo.findOne({
      where: { bookId, format },
      relations: { book: true },
    });
    if (!edition || edition.book?.status !== BookStatus.PUBLISHED) {
      throw new NotFoundException('content.preview_not_found');
    }

    const asset = await this.assetRepo.findOne({
      where: {
        editionId: edition.id,
        kind: AssetKind.PREVIEW,
        status: AssetStatus.READY,
      },
    });
    if (!asset || !asset.r2Key) {
      throw new NotFoundException('content.preview_not_found');
    }
    if (asset.previewLocked) {
      // Bepul emas — to'liq delivery (litsenziya) 3-bosqichda.
      throw new ForbiddenException('content.preview_locked');
    }

    this.ensureReady();
    const dek = this.crypto.unwrapDek({
      wrappedDek: asset.wrappedDek!,
      wrapIv: asset.wrapIv!,
      wrapAuthTag: asset.wrapAuthTag!,
      kekId: asset.kekId!,
    });
    const url = await this.storage.presignGet(asset.r2Key, this.previewTtl);
    return {
      url,
      key: dek.toString('base64'),
      iv: asset.iv!,
      algo: 'aes-256-ctr',
      mime: asset.mime,
      expiresIn: this.previewTtl,
    };
  }

  // ── Yordamchilar ────────────────────────────────────────────────

  private async requireEdition(editionId: string): Promise<BookEdition> {
    const edition = await this.editionRepo.findOne({
      where: { id: editionId },
    });
    if (!edition) {
      throw new NotFoundException('content.edition_not_found');
    }
    return edition;
  }

  /**
   * Bitta bobni (asset) o'chiradi — DB yozuvi va R2'dagi fayllari bilan.
   * Audio bob o'chsa edition davomiyligi qayta hisoblanadi.
   *
   * Qolgan boblarning `order` raqamlari **qayta raqamlanmaydi** — masalan
   * 1,2,3,4 dan 3-si o'chsa 1,2,4 qoladi. Bu ataylab: raqamlar o'zgarsa
   * offline yuklab olgan klientlardagi boblar aralashib ketardi.
   */
  async removeAsset(editionId: string, kind: AssetKind, order = 0): Promise<void> {
    await this.requireEdition(editionId);
    const asset = await this.requireAsset(editionId, kind, order);

    // Kalitlarni oldindan olib qolamiz — yozuv o'chgach topib bo'lmaydi.
    const orphanKeys = [asset.r2Key, asset.rawKey].filter((key): key is string => !!key);

    await this.assetRepo.remove(asset);

    if (kind === AssetKind.CONTENT) {
      await this.recomputeEditionDuration(editionId);
    }

    // R2 tozalash — best-effort: DB allaqachon toza, fayl qolsa ham zarar yo'q.
    for (const key of orphanKeys) {
      await this.storage.deleteContent(key).catch(() => undefined);
    }
  }

  /** Edition davomiyligi = tayyor CONTENT boblar yig'indisi (bo'lmasa null). */
  private async recomputeEditionDuration(editionId: string): Promise<void> {
    const chapters = await this.assetRepo.find({
      where: { editionId, kind: AssetKind.CONTENT, status: AssetStatus.READY },
      select: { id: true, durationSeconds: true },
    });
    const total = chapters.reduce((sum, c) => sum + (c.durationSeconds ?? 0), 0);
    await this.editionRepo.update({ id: editionId }, { durationSeconds: total || null });
  }

  private async requireAsset(
    editionId: string,
    kind: AssetKind,
    order = 0,
  ): Promise<EncryptedAsset> {
    const asset = await this.assetRepo.findOne({
      where: { editionId, kind, order },
    });
    if (!asset) {
      throw new NotFoundException('content.asset_not_found');
    }
    return asset;
  }

  private ensureReady(): void {
    if (!this.storage.configured) {
      throw new ServiceUnavailableException('storage.not_configured');
    }
    if (!this.crypto.enabled) {
      throw new ServiceUnavailableException('content.encryption_disabled');
    }
  }

  private resolveExt(format: BookFormat, mime: string): string {
    const map = format === BookFormat.AUDIO ? AUDIO_MIME : EBOOK_MIME;
    const ext = map[mime];
    if (!ext) {
      throw new BadRequestException('content.invalid_format');
    }
    return ext;
  }

  /**
   * Ruxsat etilgan maksimal hajm. Word (.doc/.docx) alohida: uni worker
   * **xotirada** EPUB'ga o'giradi, shuning uchun chegara konvertatsiya
   * chegarasi bilan bir xil — aks holda fayl yuklanib, keyin FAILED bo'lardi.
   */
  private maxBytes(format: BookFormat, kind: AssetKind, mime?: string | null): number {
    if (mime === DOC_MIME || mime === DOCX_MIME) {
      return WORD_MAX_BYTES;
    }
    if (kind === AssetKind.PREVIEW) {
      return MAX_PREVIEW_BYTES;
    }
    return format === BookFormat.AUDIO ? MAX_AUDIO_BYTES : MAX_EBOOK_BYTES;
  }
  /**
   * Kitobning audio boblari — **ochiq ro'yxat** (§3.17).
   *
   * Kirish huquqi tekshirilmaydi: kitob sahifasidagi "Boblar · 18"
   * bo'limi obunasiz ham chiziladi. Kontentning o'zi baribir
   * `POST /books/:id/content` va litsenziya orqali beriladi — bu yerda
   * faqat nom, tartib va davomiylik bor.
   *
   * Faqat `READY` assetlar: hali yuklanmagan yoki xato bilan tugagan bob
   * ilovada "mavjud" bo'lib ko'rinmasin. `order` `/content` javobidagi
   * qiymat bilan aynan bir xil (bob o'chirilsa oraliq qoladi).
   */
  async listPublicChapters(bookId: string, format: BookFormat): Promise<BookChaptersDto> {
    // E-kitob boblari mundarijadan keladi, assetlardan emas: mundarija
    // ochiq, moslik jadvalidan esa bosma bet qo'shiladi (content.md §7).
    if (format === BookFormat.EBOOK) {
      return { format, items: await this.chapterMap.listEbookChapters(bookId) };
    }

    // Nashr qilinmagan kitob ochiq endpointda ko'rinmasin.
    const book = await this.bookRepo.findOne({
      where: { id: bookId, status: BookStatus.PUBLISHED },
      select: { id: true },
    });
    if (!book) {
      throw new NotFoundException('content.book_not_found');
    }

    // "Tez orada" format ommaviy javobdan butunlay yashiriladi
    // (BACKEND_API.md §3.17) — bob nomlari ham chiqmasligi kerak.
    if ((await this.v2Projection.comingSoonFormats(bookId)).includes(format)) {
      return { format, items: [] };
    }

    const assets = await this.assetRepo.find({
      where: {
        kind: AssetKind.CONTENT,
        status: AssetStatus.READY,
        // `isActive` ataylab tekshirilmaydi: loyihada u faqat yoziladi,
        // hech qayerda filtr emas. `GET /books/:id` nofaol nashrni ham
        // qaytaradi va `POST /books/:id/content` uning boblarini baribir
        // yetkazadi — bu yerda cheklasak, kitob o'ynaydi-yu, boblar
        // ro'yxati bo'sh ko'rinardi. Hammasini `isActive` ga bo'ysundirish
        // alohida ish (§3.17 ommaviy `editions[]` uchun shuni talab qiladi).
        edition: { bookId, format },
      },
      // `relations` ataylab yo'q: ichma-ich `where` o'zi JOIN hosil qiladi,
      // `relations` esa butun nashr qatorini (jumladan `toc` ni) xotiraga
      // tortardi — bu yerda undan hech narsa o'qilmaydi.
      select: { id: true, order: true, title: true, durationSeconds: true },
      order: { order: 'ASC' },
    });

    return {
      format,
      items: assets.map((asset) => ({
        order: asset.order,
        title: asset.title as LocalizedTextDto | null,
        durationSeconds: asset.durationSeconds,
      })),
    };
  }
}
