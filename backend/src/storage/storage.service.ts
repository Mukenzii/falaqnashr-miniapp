import { Readable } from 'stream';
import { randomUUID } from 'crypto';
import sharp from 'sharp';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Yuklash uchun ruxsat etilgan rasm turlari va mos kengaytmasi. */
const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** Rasm hajmi chegarasi (5 MB). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Audio kontent hajmi chegarasi (500 MB). */
export const MAX_AUDIO_BYTES = 500 * 1024 * 1024;

/** E-kitob hajmi chegarasi (100 MB). */
export const MAX_EBOOK_BYTES = 100 * 1024 * 1024;

/** Preview (bepul namuna) hajmi chegarasi (50 MB). */
export const MAX_PREVIEW_BYTES = 50 * 1024 * 1024;

export interface ObjectMeta {
  /** Bayt hajmi (HeadObject ContentLength). */
  size: number;
  /** Saqlangan content-type (bo'lmasa null). */
  contentType: string | null;
}

export interface UploadParams {
  /** Obyekt kaliti, masalan `avatars/<id>/<uuid>.jpg`. */
  key: string;
  body: Buffer;
  contentType: string;
}

/**
 * Cloudflare R2 (S3-mos) bilan fayl saqlash. Sozlanmagan bo'lsa yuklash
 * `storage.not_configured` xatosini beradi (ilova baribir ishlaydi).
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client | null;
  /** Ommaviy bucket — rasmlar (muqova, avatar, banner, ikonka). Public-read. */
  private readonly bucket: string;
  /** Maxfiy bucket — kontent pipeline (raw/content/backup). Public-read OCHIQ EMAS. */
  private readonly contentBucket: string;
  private readonly publicUrl: string;

  constructor(config: ConfigService) {
    const accountId = config.get<string>('storage.r2.accountId');
    const accessKeyId = config.get<string>('storage.r2.accessKeyId');
    const secretAccessKey = config.get<string>('storage.r2.secretAccessKey');
    this.bucket = config.get<string>('storage.r2.bucket') ?? '';
    // Alohida maxfiy bucket berilmasa — bitta bucketda ishlaymiz (orqaga mos).
    this.contentBucket = config.get<string>('storage.r2.contentBucket') || this.bucket;
    this.publicUrl = (config.get<string>('storage.r2.publicUrl') ?? '').replace(/\/+$/, '');

    const ready = !!accountId && !!accessKeyId && !!secretAccessKey && !!this.bucket;
    this.client = ready
      ? new S3Client({
          region: 'auto',
          endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
          credentials: { accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey! },
        })
      : null;

    if (!ready) {
      this.logger.warn("R2 sozlanmagan — fayl yuklash o'chiq (R2_* env qiymatlarini bering).");
    } else if (this.publicUrl.includes('r2.cloudflarestorage.com')) {
      // Keng tarqalgan xato: R2_PUBLIC_URL'ga S3 API endpoint qo'yilgan —
      // u brauzerда ochilmaydi (Authorization xatosi). r2.dev yoki maxsus domen kerak.
      this.logger.warn(
        "R2_PUBLIC_URL S3 API endpoint'iga o'xshaydi — bu ommaviy o'qish uchun " +
          'ishlamaydi. r2.dev subdomeni yoki maxsus domen manzilini bering.',
      );
    }
    if (ready && this.contentBucket === this.bucket) {
      // Production'da shifrlanmagan xom/zaxira fayllar ommaviy bucketda turmasligi
      // uchun alohida private bucket tavsiya etiladi.
      this.logger.warn(
        'Kontent va rasm bitta bucketda — productionда R2_CONTENT_BUCKET (private) bering.',
      );
    }
  }

  get configured(): boolean {
    return this.client !== null;
  }

  /** Faylni R2'ga yuklaydi va ommaviy URL qaytaradi. */
  async upload(params: UploadParams): Promise<string> {
    if (!this.client) {
      throw new ServiceUnavailableException('storage.not_configured');
    }
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
      }),
    );
    return `${this.publicUrl}/${params.key}`;
  }

  /** Obyektni o'chiradi (sozlanmagan yoki kalit topilmasa — jim o'tadi). */
  async delete(key: string): Promise<void> {
    if (!this.client) {
      return;
    }
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  /** Maxfiy (kontent) bucketdagi obyektni o'chiradi — raw/content/backup tozalash. */
  async deleteContent(key: string): Promise<void> {
    if (!this.client) {
      return;
    }
    await this.client.send(new DeleteObjectCommand({ Bucket: this.contentBucket, Key: key }));
  }

  /** Maxfiy bucket ichida nusxalaydi (xom faylni `backup/` ga). */
  async copy(srcKey: string, destKey: string): Promise<void> {
    this.requireClient();
    await this.client!.send(
      new CopyObjectCommand({
        Bucket: this.contentBucket,
        CopySource: `${this.contentBucket}/${srcKey}`,
        Key: destKey,
      }),
    );
  }

  // ── Kontent pipeline (shifrlangan fayllar — maxfiy bucket) ─────────────

  /**
   * Brauzer to'g'ridan-to'g'ri R2'ga PUT qilishi uchun qisqa muddatli presigned
   * URL. Katta fayllar (audio 500MB) server xotirasidan o'tmaydi — Cloudflare
   * edge'ga bevosita yuklanadi.
   */
  async presignPut(key: string, contentType: string, expiresIn: number): Promise<string> {
    this.requireClient();
    return getSignedUrl(
      this.client!,
      new PutObjectCommand({
        Bucket: this.contentBucket,
        Key: key,
        ContentType: contentType,
      }),
      { expiresIn },
    );
  }

  /** Obyektni o'qish uchun qisqa muddatli signed GET URL (preview/delivery). */
  async presignGet(key: string, expiresIn: number): Promise<string> {
    this.requireClient();
    return getSignedUrl(
      this.client!,
      new GetObjectCommand({ Bucket: this.contentBucket, Key: key }),
      {
        expiresIn,
      },
    );
  }

  /** Obyektni stream sifatida o'qiydi (shifrlash uchun raw faylni oqimda olish). */
  async getObjectStream(key: string): Promise<Readable> {
    this.requireClient();
    const res = await this.client!.send(
      new GetObjectCommand({ Bucket: this.contentBucket, Key: key }),
    );
    return res.Body as Readable;
  }

  /**
   * Stream'ni R2'ga yuklaydi (lib-storage multipart) — ciphertext oqimini
   * doimiy xotirada yozish uchun. URL emas, faqat kalit saqlanadi (maxfiy).
   */
  async uploadStream(key: string, body: Readable, contentType: string): Promise<void> {
    this.requireClient();
    const upload = new Upload({
      client: this.client!,
      params: {
        Bucket: this.contentBucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      },
    });
    await upload.done();
  }

  /** Obyekt metadatasi (hajm/tur). Topilmasa null — yuklanganini tekshirish uchun. */
  async headObject(key: string): Promise<ObjectMeta | null> {
    this.requireClient();
    try {
      const res = await this.client!.send(
        new HeadObjectCommand({ Bucket: this.contentBucket, Key: key }),
      );
      return {
        size: res.ContentLength ?? 0,
        contentType: res.ContentType ?? null,
      };
    } catch {
      return null;
    }
  }

  /** `prefix/<uuid>.<ext>` ko'rinishida unikal obyekt kaliti (maxfiy fayllar uchun). */
  buildObjectKey(prefix: string, ext: string): string {
    return `${prefix}/${randomUUID()}.${ext}`;
  }

  private requireClient(): void {
    if (!this.client) {
      throw new ServiceUnavailableException('storage.not_configured');
    }
  }

  /**
   * Rasmni tekshiradi (tur + hajm) va `prefix` ostida unikal obyekt kaliti
   * yaratadi. Noto'g'ri tur/hajm — i18n bilan 400.
   */
  buildImageKey(prefix: string, mimeType: string, size: number): string {
    const ext = IMAGE_EXTENSIONS[mimeType];
    if (!ext) {
      throw new BadRequestException('storage.invalid_image_type');
    }
    if (size > MAX_IMAGE_BYTES) {
      throw new BadRequestException('storage.file_too_large');
    }
    return `${prefix}/${randomUUID()}.webp`;
  }

  /**
   * Rasmni yuklab, yangi URL qaytaradi va (bo'lsa) eski rasmni o'chiradi.
   * Entity rasm maydonini (coverUrl, photoUrl, iconUrl...) almashtirish uchun.
   */
  async replaceImage(params: {
    folder: string;
    file?: Express.Multer.File;
    previousUrl?: string | null;
  }): Promise<string> {
    if (!params.file) {
      throw new BadRequestException('storage.file_required');
    }
    const key = this.buildImageKey(params.folder, params.file.mimetype, params.file.size);

    let optimizedBuffer: Buffer;
    try {
      optimizedBuffer = await sharp(params.file.buffer)
        .resize({ width: 1080, withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
    } catch (err) {
      this.logger.error('Rasm optimizatsiyasida xatolik', err);
      throw new BadRequestException('storage.invalid_image_type');
    }

    const url = await this.upload({
      key,
      body: optimizedBuffer,
      contentType: 'image/webp',
    });

    const oldKey = this.keyFromUrl(params.previousUrl ?? null);
    if (oldKey) {
      await this.delete(oldKey).catch(() => undefined); // best-effort tozalash
    }
    return url;
  }

  /** Ommaviy URL'dan obyekt kalitini ajratadi (o'chirish uchun); mos kelmasa null. */
  keyFromUrl(url: string | null): string | null {
    if (!url || !this.publicUrl || !url.startsWith(`${this.publicUrl}/`)) {
      return null;
    }
    return url.slice(this.publicUrl.length + 1);
  }
}
