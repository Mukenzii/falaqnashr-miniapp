import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, PayloadTooLargeException } from '@nestjs/common';
import sharp from 'sharp';
import { StorageService } from '@storage';
import { sanitizeSvg } from './svg-sanitizer';
import {
  DEFAULT_UPLOAD_FOLDER,
  isUploadFolder,
  MAX_UPLOAD_BYTES,
  SVG,
  UPLOAD_FOLDER_NAMES,
  UPLOAD_FOLDERS,
  UploadFolder,
} from './upload-folder';

export interface UploadResult {
  url: string;
  name: string;
  size: number;
  mimeType: string;
}

/** Yuklangan fayllar shu prefiks ostida — v1 rasmlaridan ajralib tursin. */
const KEY_PREFIX = 'v2';

@Injectable()
export class UploadsService {
  constructor(private readonly storage: StorageService) {}

  /**
   * Admin rasmini R2 ga yuklaydi va doimiy ommaviy URL qaytaradi
   * (ADMIN_API.md §1.8).
   *
   * Turni faylning **mazmuni** hal qiladi, klient yuborgan `mimetype` emas:
   * rastr sharp orqali qayta kodlanadi (rasm bo'lmasa yiqiladi), SVG esa
   * parser bilan tozalanadi (ildizi `<svg>` bo'lmasa rad etiladi).
   */
  async upload(file: Express.Multer.File | undefined, folder?: string): Promise<UploadResult> {
    if (!file) throw new BadRequestException('storage.file_required');
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new PayloadTooLargeException('storage.upload_too_large');
    }

    const target = this.resolveFolder(folder);
    this.assertFormatAllowed(target, file.mimetype);

    return file.mimetype === SVG ? this.uploadSvg(file, target) : this.uploadRaster(file, target);
  }

  private async uploadSvg(file: Express.Multer.File, folder: UploadFolder): Promise<UploadResult> {
    const sanitized = sanitizeSvg(file.buffer.toString('utf8'));
    if (sanitized === null) throw new BadRequestException('storage.empty_svg');

    const body = Buffer.from(sanitized, 'utf8');
    const url = await this.storage.upload({
      key: this.buildKey(folder, 'svg'),
      body,
      contentType: SVG,
    });

    return { url, name: file.originalname, size: body.byteLength, mimeType: SVG };
  }

  private async uploadRaster(
    file: Express.Multer.File,
    folder: UploadFolder,
  ): Promise<UploadResult> {
    let body: Buffer;
    try {
      body = await sharp(file.buffer)
        .resize({ width: 1080, withoutEnlargement: true })
        .webp({ quality: 90 })
        .toBuffer();
    } catch {
      throw new BadRequestException('storage.invalid_upload');
    }

    const url = await this.storage.upload({
      key: this.buildKey(folder, 'webp'),
      body,
      contentType: 'image/webp',
    });

    return { url, name: file.originalname, size: body.byteLength, mimeType: 'image/webp' };
  }

  private resolveFolder(folder?: string): UploadFolder {
    if (!folder) return DEFAULT_UPLOAD_FOLDER;
    if (!isUploadFolder(folder)) {
      throw new BadRequestException(
        `Noma'lum papka: ${folder}. Mumkin bo'lganlari: ${UPLOAD_FOLDER_NAMES.join(', ')}`,
      );
    }
    return folder;
  }

  private assertFormatAllowed(folder: UploadFolder, mimeType: string): void {
    if (!UPLOAD_FOLDERS[folder].includes(mimeType as never)) {
      throw new BadRequestException(
        `"${folder}" papkasi uchun ruxsat etilgan formatlar: ${UPLOAD_FOLDERS[folder].join(', ')}`,
      );
    }
  }

  private buildKey(folder: UploadFolder, extension: string): string {
    return `${KEY_PREFIX}/${folder}/${randomUUID()}.${extension}`;
  }
}
