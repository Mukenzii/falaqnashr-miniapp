import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Job } from 'bullmq';
import { Readable } from 'stream';
import { Repository } from 'typeorm';
import { StorageService } from '@storage';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { CryptoService } from './crypto/crypto.service';
import { EncryptedAsset } from './encrypted-asset.entity';
import { AssetKind } from './asset-kind.enum';
import { AssetStatus } from './asset-status.enum';
import { extractEpubToc } from './epub-toc.util';
import { DocxConvertService, EPUB_MIME, WORD_MAX_BYTES } from './docx/docx-convert.service';
import { normalizeEpub } from './docx/epub-normalizer';
import { epubProfileViolations } from './docx/falaq-profile';
import { AssetConversionInfo } from './docx/conversion.types';
import { CONTENT_QUEUE, EncryptJobData } from './content.constants';

/** Audio davomiyligini o'qish uchun maksimal vaqt (ms) — best-effort, osilib qolmasin. */
const DURATION_TIMEOUT_MS = 20_000;

/** EPUB TOC ajratish uchun maksimal fayl hajmi (xotira himoyasi). */
const TOC_MAX_BYTES = 30 * 1024 * 1024;

/**
 * `music-metadata` paketining bizga kerakli qismi uchun minimal interfeys.
 * Atayin `typeof import('music-metadata')` ishlatmaymiz — paket sof ESM va shu
 * type compile vaqtida uni majburiy qiladi (o'rnatilmasa build buziladi).
 * Bu yerda esa import faqat runtime'da (dinamik) — paket bo'lmasa best-effort
 * ravishda davomiylik o'qilmaydi, lekin shifrlash va build ishlayveradi.
 */
interface MusicMetadata {
  parseStream(
    stream: Readable,
    fileInfo?: { mimeType?: string; size?: number },
    options?: { duration?: boolean },
  ): Promise<{ format: { duration?: number } }>;
}

/**
 * Sof ESM paketni CommonJS'dan yuklaydi. `new Function` TypeScript'ning
 * `import()`'ni `require()`'ga aylantirishini oldini oladi (ERR_REQUIRE_ESM).
 */
const importMusicMetadata = new Function('m', 'return import(m)') as (
  m: string,
) => Promise<MusicMetadata>;

/**
 * Xom faylni R2'dan oqimda o'qiydi → AES-256-CTR bilan shifrlaydi → ciphertext'ni
 * R2'ga yozadi → DEK'ni KEK bilan o'rab saqlaydi → xom faylni o'chiradi.
 * Hammasi oqimda — 500MB fayl ham doimiy xotirada qayta ishlanadi.
 *
 * Audio kontent (CONTENT) uchun davomiylik (durationSeconds) faylдан avtomat
 * o'qilib edition'ga yoziladi — admin qo'lda kiritmaydi (best-effort).
 */
@Processor(CONTENT_QUEUE)
export class ContentProcessor extends WorkerHost {
  private readonly logger = new Logger(ContentProcessor.name);
  private readonly keepOriginal: boolean;

  constructor(
    @InjectRepository(EncryptedAsset)
    private readonly assetRepo: Repository<EncryptedAsset>,
    @InjectRepository(BookEdition)
    private readonly editionRepo: Repository<BookEdition>,
    private readonly storage: StorageService,
    private readonly crypto: CryptoService,
    private readonly docx: DocxConvertService,
    config: ConfigService,
  ) {
    super();
    this.keepOriginal = config.get<boolean>('content.keepOriginal') ?? false;
  }

  async process(job: Job<EncryptJobData>): Promise<void> {
    const asset = await this.assetRepo.findOne({
      where: { id: job.data.assetId },
    });
    if (!asset) {
      this.logger.warn(`Asset topilmadi: ${job.data.assetId}`);
      return;
    }

    let rawKey = asset.rawKey;
    const previousKey = asset.r2Key;
    try {
      if (!rawKey) {
        throw new Error('content.upload_not_found');
      }

      // Word hujjati bo'lsa avval toza EPUB'ga o'giramiz — keyingi bosqichlar
      // (shifrlash, TOC) oddiy EPUB bilan ishlaydi. Tayyor yuklangan EPUB esa
      // Falaq profiliga keltiriladi — mobil reader qaysi manbadan kelgan
      // bo'lmasin bitta teglar to'plamini ko'radi (Word natijasi allaqachon profilda).
      if (DocxConvertService.isWordMime(asset.mime)) {
        rawKey = await this.convertWordIfNeeded(asset, rawKey);
      } else {
        rawKey = await this.normalizeEpubIfNeeded(asset, rawKey);
      }

      const rawStream = await this.storage.getObjectStream(rawKey);
      const dek = this.crypto.generateDek();
      const iv = this.crypto.generateContentIv();
      const cipher = this.crypto.createContentCipher(dek, iv);
      // Xom oqimdagi xatoni cipher'ga uzatamiz — aks holda yuklash osilib qoladi.
      rawStream.on('error', (err) => cipher.destroy(err));

      const contentKey = this.storage.buildObjectKey(
        `content/${asset.editionId}/${asset.kind.toLowerCase()}`,
        'enc',
      );
      await this.storage.uploadStream(
        contentKey,
        rawStream.pipe(cipher),
        'application/octet-stream',
      );

      const wrap = this.crypto.wrapDek(dek);
      asset.r2Key = contentKey;
      asset.iv = iv.toString('hex');
      asset.wrappedDek = wrap.wrappedDek;
      asset.wrapIv = wrap.wrapIv;
      asset.wrapAuthTag = wrap.wrapAuthTag;
      asset.kekId = wrap.kekId;
      asset.status = AssetStatus.READY;
      asset.processingError = null;
      asset.rawKey = null;
      await this.assetRepo.save(asset);

      // Audio davomiyligini xom fayldan o'qib edition'ga yozamiz (best-effort,
      // xom o'chirilishidan oldin). Shifrlash muvaffaqiyatiga ta'sir qilmaydi.
      await this.tryExtractAudioDuration(asset, rawKey);

      // E-kitob mundarijasini (TOC) xom EPUB'dan ajratib edition'ga yozamiz.
      await this.tryExtractEpubToc(asset, rawKey);

      // Zaxira (TZ §6.1): xom originalni `backup/` ga ko'chiramiz (yoqilgan bo'lsa).
      if (this.keepOriginal) {
        await this.storage
          .copy(rawKey, rawKey.replace(/^raw\//, 'backup/'))
          .catch((err) =>
            this.logger.warn(
              `Original zaxira xatosi (${asset.id}): ${err instanceof Error ? err.message : err}`,
            ),
          );
      }

      // Tozalash (best-effort): xom fayl + eski ciphertext (maxfiy bucket).
      await this.storage.deleteContent(rawKey).catch(() => undefined);
      if (previousKey && previousKey !== contentKey) {
        await this.storage.deleteContent(previousKey).catch(() => undefined);
      }
      this.logger.log(`Asset shifrlandi: ${asset.id} → ${contentKey}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown';
      asset.status = AssetStatus.FAILED;
      asset.processingError = message;
      await this.assetRepo.save(asset);
      this.logger.error(`Shifrlash xatosi (${asset.id}): ${message}`);
      throw err;
    }
  }

  /**
   * Xom fayl Word (DOC/DOCX) bo'lsa — uni EPUB'ga o'girib `raw/` ga yangi kalit
   * bilan yozadi, asl Word faylini (zaxira sozlangan bo'lsa `backup/` ga
   * ko'chirib) o'chiradi va asset'ni EPUB sifatida yangilaydi. Xato bo'lsa
   * tashlaydi — asset FAILED bo'ladi, sababi `processingError`da.
   */
  private async convertWordIfNeeded(asset: EncryptedAsset, rawKey: string): Promise<string> {
    if (!DocxConvertService.isWordMime(asset.mime)) return rawKey;

    const source = await this.streamToBuffer(await this.storage.getObjectStream(rawKey));
    const meta = await this.conversionMeta(asset.editionId);
    const { epub, info } = await this.docx.convert(source, asset.mime!, meta);

    const epubKey = this.storage.buildObjectKey(
      `raw/${asset.editionId}/${asset.kind.toLowerCase()}_${asset.order}`,
      'epub',
    );
    await this.storage.uploadStream(epubKey, Readable.from(epub), EPUB_MIME);

    if (this.keepOriginal) {
      await this.storage
        .copy(rawKey, rawKey.replace(/^raw\//, 'backup/'))
        .catch((err) =>
          this.logger.warn(
            `Word original zaxira xatosi (${asset.id}): ${err instanceof Error ? err.message : err}`,
          ),
        );
    }
    await this.storage.deleteContent(rawKey).catch(() => undefined);

    asset.rawKey = epubKey;
    asset.mime = EPUB_MIME;
    asset.sizeBytes = epub.length;
    asset.conversion = info;
    await this.assetRepo.save(asset);
    this.logger.log(
      `Word → EPUB (${asset.id}): ${info.chapters} hujjat, tanilmagan uslublar: ` +
        (info.unrecognisedStyles.join(', ') || "yo'q"),
    );
    return epubKey;
  }

  /**
   * To'g'ridan-to'g'ri yuklangan EPUB'ni (Word'dan emas) Falaq profiliga
   * keltiradi va `raw/` ga yangi kalit bilan yozadi. Bizning quruvchi yasagan
   * EPUB (profil meta) o'zgarmaydi. Juda katta fayl — o'tkazib yuboriladi
   * (ogohlantirish `conversion.warnings` da), shifrlash davom etadi.
   */
  private async normalizeEpubIfNeeded(asset: EncryptedAsset, rawKey: string): Promise<string> {
    if (asset.mime !== EPUB_MIME) return rawKey;
    if (asset.sizeBytes && asset.sizeBytes > WORD_MAX_BYTES) {
      this.logger.warn(`EPUB juda katta, profilga keltirilmadi (${asset.id}): ${asset.sizeBytes}B`);
      asset.conversion = this.conversionInfo(asset, 0, 0, [
        `Fayl ${asset.sizeBytes} bayt — profilga keltirish o'tkazib yuborildi (maks ${WORD_MAX_BYTES})`,
      ]);
      await this.assetRepo.save(asset);
      return rawKey;
    }

    const source = await this.streamToBuffer(await this.storage.getObjectStream(rawKey));
    const meta = await this.conversionMeta(asset.editionId);
    const result = await normalizeEpub(source, meta);
    if (result.skipped || !result.epub) {
      this.logger.log(`EPUB allaqachon Falaq profilida (${asset.id})`);
      return rawKey;
    }

    const epubKey = this.storage.buildObjectKey(
      `raw/${asset.editionId}/${asset.kind.toLowerCase()}_${asset.order}`,
      'epub',
    );
    await this.storage.uploadStream(epubKey, Readable.from(result.epub), EPUB_MIME);
    if (this.keepOriginal) {
      await this.storage
        .copy(rawKey, rawKey.replace(/^raw\//, 'backup/'))
        .catch((err) =>
          this.logger.warn(
            `EPUB original zaxira xatosi (${asset.id}): ${err instanceof Error ? err.message : err}`,
          ),
        );
    }
    await this.storage.deleteContent(rawKey).catch(() => undefined);

    const removed = Object.entries(result.removedTags)
      .sort((a, b) => b[1] - a[1])
      .map(([tag, n]) => `${tag}×${n}`)
      .join(', ');
    const warnings = [
      `Falaq profiliga keltirildi: yechilgan teglar — ${removed || "yo'q"}`,
      ...(result.injectedHeadings
        ? [`Manba mundarijasidan ${result.injectedHeadings} sarlavha kiritildi`]
        : []),
      ...(result.footnotes ? [`${result.footnotes} izoh profil shakliga o'tkazildi`] : []),
    ];
    const violations = await epubProfileViolations(result.epub);
    if (Object.keys(violations).length) {
      const detail = Object.entries(violations)
        .map(([k, n]) => `${k}×${n}`)
        .join(', ');
      warnings.push(`Falaq profiliga mos emas: ${detail}`);
      this.logger.warn(`EPUB profil buzilishi (${asset.id}): ${detail}`);
    }
    asset.conversion = this.conversionInfo(asset, result.chapters, result.images, warnings);
    asset.rawKey = epubKey;
    asset.sizeBytes = result.epub.length;
    await this.assetRepo.save(asset);
    this.logger.log(
      `EPUB → Falaq profili (${asset.id}): ${result.chapters} hujjat; ${warnings[0]}`,
    );
    return epubKey;
  }

  private conversionInfo(
    asset: EncryptedAsset,
    chapters: number,
    images: number,
    warnings: string[],
  ): AssetConversionInfo {
    return {
      sourceMime: asset.mime ?? EPUB_MIME,
      sourceSizeBytes: Number(asset.sizeBytes ?? 0),
      chapters,
      images,
      unrecognisedStyles: [],
      warnings,
      convertedAt: new Date().toISOString(),
    };
  }

  /** EPUB metadata'si uchun kitob nomi va mualliflari (uz, bo'lmasa mavjud til). */
  private async conversionMeta(
    editionId: string,
  ): Promise<{ title: string; authors: string[]; language: string }> {
    const edition = await this.editionRepo.findOne({
      where: { id: editionId },
      relations: { book: { authors: true } },
    });
    const pick = (text: Record<string, string | undefined> | null | undefined): string =>
      text?.uz || Object.values(text ?? {}).find((v) => !!v) || '';
    return {
      title: pick(edition?.book?.title) || 'Kitob',
      authors: (edition?.book?.authors ?? []).map((a) => pick(a.name)).filter(Boolean),
      language: 'uz',
    };
  }

  /**
   * Audio CONTENT asset'ining davomiyligini xom fayldan o'qib, edition'ning
   * `durationSeconds`iga yozadi. To'liq best-effort — har qanday xato (import,
   * parse, timeout, DB) yutiladi va shifrlash oqimini buzmaydi.
   */
  private async tryExtractAudioDuration(asset: EncryptedAsset, rawKey: string): Promise<void> {
    if (asset.kind !== AssetKind.CONTENT) return;
    if (!asset.mime?.startsWith('audio/')) return;
    try {
      const seconds = await this.readDurationSeconds(rawKey, asset.mime, asset.sizeBytes);
      if (seconds && seconds > 0) {
        // Bu bob (asset) davomiyligini yozamiz.
        asset.durationSeconds = Math.round(seconds);
        await this.assetRepo.save(asset);
        // Edition jami = barcha tayyor CONTENT boblar yig'indisi.
        await this.recomputeEditionDuration(asset.editionId);
        this.logger.log(`Audio bob davomiyligi: asset ${asset.id} = ${asset.durationSeconds}s`);
      }
    } catch (err) {
      this.logger.warn(
        `Davomiylik o'qilmadi (${asset.id}): ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  /**
   * E-kitob (EPUB) CONTENT asset'idan mundarija ajratib edition.toc'ga yozadi.
   * To'liq best-effort — har qanday xato (parse, hajm, DB) yutiladi va shifrlash
   * oqimini buzmaydi (toc null qoladi → admin qo'lda kiritadi).
   */
  private async tryExtractEpubToc(asset: EncryptedAsset, rawKey: string): Promise<void> {
    if (asset.kind !== AssetKind.CONTENT) return;
    if (asset.mime !== 'application/epub+zip') return;
    if (asset.sizeBytes && asset.sizeBytes > TOC_MAX_BYTES) {
      this.logger.warn(`EPUB juda katta, TOC o'tkazildi (${asset.id}): ${asset.sizeBytes}B`);
      return;
    }
    try {
      const stream = await this.storage.getObjectStream(rawKey);
      const buffer = await this.streamToBuffer(stream);
      const { toc, source } = await extractEpubToc(buffer);
      await this.editionRepo.update({ id: asset.editionId }, { toc: toc.length ? toc : null });
      this.logger.log(
        `EPUB TOC: edition ${asset.editionId} — ${toc.length} bob (manba: ${source})`,
      );
    } catch (err) {
      this.logger.warn(
        `TOC ajratilmadi (${asset.id}): ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  /** Oqimni to'liq bufferga yig'adi (EPUB zip random-access talab qiladi). */
  private streamToBuffer(stream: Readable): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      stream.on('data', (c: Buffer) => chunks.push(c));
      stream.on('end', () => resolve(Buffer.concat(chunks)));
      stream.on('error', reject);
    });
  }

  /** Edition'ning jami davomiyligi = barcha READY CONTENT boblar yig'indisi. */
  private async recomputeEditionDuration(editionId: string): Promise<void> {
    const chapters = await this.assetRepo.find({
      where: { editionId, kind: AssetKind.CONTENT, status: AssetStatus.READY },
      select: { durationSeconds: true },
    });
    const total = chapters.reduce((sum, c) => sum + (c.durationSeconds ?? 0), 0);
    await this.editionRepo.update({ id: editionId }, { durationSeconds: total || null });
  }

  /** Xom audio oqimidan davomiylikni (sekund) o'qiydi; timeout bilan cheklangan. */
  private async readDurationSeconds(
    rawKey: string,
    mimeType: string,
    sizeBytes: number | null,
  ): Promise<number | null> {
    const { parseStream } = await importMusicMetadata('music-metadata');
    const stream = await this.storage.getObjectStream(rawKey);
    try {
      const metadata = await this.withTimeout(
        parseStream(stream, { mimeType, size: sizeBytes ?? undefined }, { duration: true }),
        DURATION_TIMEOUT_MS,
        () => stream.destroy(),
      );
      return metadata.format.duration ?? null;
    } finally {
      stream.destroy();
    }
  }

  /** Promise'ni `ms` ichida bajarilishini kafolatlaydi; o'tib ketsa oqimni uzadi. */
  private withTimeout<T>(promise: Promise<T>, ms: number, onTimeout: () => void): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        onTimeout();
        reject(new Error('duration_timeout'));
      }, ms);
      promise.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (error: unknown) => {
          clearTimeout(timer);
          reject(error instanceof Error ? error : new Error(String(error)));
        },
      );
    });
  }
}
