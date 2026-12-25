import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'child_process';
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import mammoth from 'mammoth';
import { SettingsService } from '@modules/settings/settings.service';
import { AssetConversionInfo } from './conversion.types';
import { DOCX_STYLE_MAP_SETTING, mergeStyleMap } from './docx-style-map';
import { buildEpub, EpubImage } from './epub-builder';
import { epubProfileViolations } from './falaq-profile';

export const DOC_MIME = 'application/msword';
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const EPUB_MIME = 'application/epub+zip';

/** Konvertatsiya xotirada ketadi — juda katta Word fayllarini rad etamiz. */
export const WORD_MAX_BYTES = 50 * 1024 * 1024;

const IMAGE_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
};

export interface ConversionMeta {
  title: string;
  authors: string[];
  language: string;
}

export interface ConversionResult {
  epub: Buffer;
  info: AssetConversionInfo;
}

/**
 * Word hujjatini (DOC/DOCX) nashriyot uslub xaritasi bilan toza EPUB 3 ga
 * o'giradi:
 *
 *   .doc  → LibreOffice (headless) → .docx     (faqat eski binar format uchun)
 *   .docx → mammoth (uslub xaritasi) → semantik HTML → epub-builder → EPUB
 *
 * Natija mavjud shifrlash pipeline'iga oddiy EPUB sifatida tushadi — TOC
 * ajratish, delivery va boshqalar o'zgarmaydi.
 */
@Injectable()
export class DocxConvertService {
  private readonly logger = new Logger(DocxConvertService.name);
  private readonly sofficePath: string;
  private readonly timeoutMs: number;

  constructor(
    private readonly settings: SettingsService,
    config: ConfigService,
  ) {
    this.sofficePath = config.get<string>('content.libreofficePath') || 'soffice';
    this.timeoutMs = config.get<number>('content.convertTimeoutMs') ?? 120_000;
  }

  static isWordMime(mime: string | null | undefined): boolean {
    return mime === DOC_MIME || mime === DOCX_MIME;
  }

  async convert(source: Buffer, mime: string, meta: ConversionMeta): Promise<ConversionResult> {
    if (!DocxConvertService.isWordMime(mime)) {
      throw new Error(`Konvertatsiya qo'llanmaydi: ${mime}`);
    }
    if (source.length > WORD_MAX_BYTES) {
      throw new Error(`Word fayli juda katta (${source.length} bayt; maks ${WORD_MAX_BYTES})`);
    }

    const docx = mime === DOC_MIME ? await this.docToDocx(source) : source;

    const images: EpubImage[] = [];
    const convertImage = mammoth.images.imgElement(async (image) => {
      const ext = IMAGE_EXT[image.contentType] ?? 'bin';
      const path = `images/img-${images.length + 1}.${ext}`;
      images.push({ path, contentType: image.contentType, data: await image.read() });
      return { src: path };
    });

    const styleMap = mergeStyleMap(await this.settings.get(DOCX_STYLE_MAP_SETTING));
    const result = await mammoth.convertToHtml(
      { buffer: docx },
      { styleMap, convertImage, ignoreEmptyParagraphs: true },
    );

    const unrecognisedStyles = new Set<string>();
    const warnings = new Set<string>();
    for (const message of result.messages) {
      const unrecognised = /^Unrecognised (?:paragraph|run|table) style: '([^']+)'/.exec(
        message.message,
      );
      if (unrecognised) unrecognisedStyles.add(unrecognised[1]);
      else warnings.add(message.message);
    }

    const built = await buildEpub({
      html: result.value,
      title: meta.title,
      authors: meta.authors,
      language: meta.language,
      images,
    });

    const violations = await epubProfileViolations(built.epub);
    if (Object.keys(violations).length) {
      const detail = Object.entries(violations)
        .map(([k, n]) => `${k}×${n}`)
        .join(', ');
      warnings.add(`Falaq profiliga mos emas: ${detail}`);
      this.logger.warn(`Word → EPUB profil buzilishi ("${meta.title}"): ${detail}`);
    }

    this.logger.log(
      `Word → EPUB: "${meta.title}" — ${built.chapters} hujjat, ${built.toc.length} mundarija, ` +
        `${images.length} rasm, tanilmagan uslublar: ${unrecognisedStyles.size}`,
    );

    return {
      epub: built.epub,
      info: {
        sourceMime: mime,
        sourceSizeBytes: source.length,
        chapters: built.chapters,
        images: images.length,
        unrecognisedStyles: [...unrecognisedStyles].sort(),
        warnings: [...warnings],
        convertedAt: new Date().toISOString(),
      },
    };
  }

  /**
   * Eski binar `.doc` ni LibreOffice (headless) bilan `.docx` ga o'giradi.
   * Har chaqiruv o'z vaqtinchalik katalogi va LO profili bilan — parallel
   * ishlar bir-birining profil qulfini kutmaydi.
   */
  private async docToDocx(source: Buffer): Promise<Buffer> {
    const dir = await mkdtemp(join(tmpdir(), 'falaq-doc-'));
    try {
      const input = join(dir, 'source.doc');
      await writeFile(input, source);
      await this.runSoffice(dir, input);
      return await readFile(join(dir, 'source.docx'));
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') {
        throw new Error(
          `LibreOffice topilmadi (${this.sofficePath}). .doc konvertatsiyasi uchun ` +
            `libreoffice-writer o'rnating yoki LIBREOFFICE_PATH bering; yoki .docx yuklang`,
        );
      }
      throw err;
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  private runSoffice(dir: string, input: string): Promise<void> {
    const args = [
      `-env:UserInstallation=file://${join(dir, 'profile')}`,
      '--headless',
      '--convert-to',
      'docx',
      '--outdir',
      dir,
      input,
    ];
    return new Promise((resolve, reject) => {
      execFile(
        this.sofficePath,
        args,
        { timeout: this.timeoutMs, env: { ...process.env, HOME: dir } },
        (err, stdout, stderr) => {
          if (err) {
            const detail = String(stderr || stdout || err.message).trim();
            reject(
              (err as NodeJS.ErrnoException).code === 'ENOENT'
                ? err
                : new Error(`LibreOffice .doc → .docx xatosi: ${detail}`),
            );
            return;
          }
          resolve();
        },
      );
    });
  }
}
