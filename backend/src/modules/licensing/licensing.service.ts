import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { StorageService } from '@storage';
import { Book } from '@modules/catalog/books/book.entity';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { Device } from '@modules/devices/device.entity';
import { CryptoService } from '@modules/content/crypto/crypto.service';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { AssetKind } from '@modules/content/asset-kind.enum';
import { AssetStatus } from '@modules/content/asset-status.enum';
import { AccessService } from '@modules/access/access.service';
import { License } from './license.entity';
import { ContentRequestDto, DeliveryChapterDto, DeliveryDto } from './dto/delivery.dto';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Faol litsenziya ko'rinishi (kutubxona uchun). */
export interface LicenseView {
  bookId: string;
  deviceId: string;
  expiresAt: Date;
}

/**
 * To'liq kontent delivery va offline litsenziya. Server "darvozabon": kirishni
 * tekshiradi, DEK'ni qurilma kaliti bilan o'rab beradi va signed URL qaytaradi.
 * Kontentning o'zi server orqali oqmaydi (R2/CDN).
 */
@Injectable()
export class LicensingService {
  private readonly licenseDays: number;
  private readonly contentUrlTtl: number;

  constructor(
    @InjectRepository(License)
    private readonly licenseRepo: Repository<License>,
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    @InjectRepository(BookEdition)
    private readonly editionRepo: Repository<BookEdition>,
    @InjectRepository(EncryptedAsset)
    private readonly assetRepo: Repository<EncryptedAsset>,
    @InjectRepository(Device)
    private readonly deviceRepo: Repository<Device>,
    private readonly access: AccessService,
    private readonly crypto: CryptoService,
    private readonly storage: StorageService,
    config: ConfigService,
  ) {
    this.licenseDays = config.get<number>('licensing.licenseDays') ?? 30;
    this.contentUrlTtl = config.get<number>('licensing.contentUrlTtl') ?? 3600;
  }

  /**
   * Kitobning to'liq kontentini yetkazadi: kirish tekshiruvi → DEK'ni qurilma
   * kaliti bilan o'rash → litsenziya yangilash → signed URL.
   */
  async deliver(userId: string, bookId: string, dto: ContentRequestDto): Promise<DeliveryDto> {
    const book = await this.bookRepo.findOne({ where: { id: bookId } });
    if (!book) {
      throw new NotFoundException('license.book_not_found');
    }

    const edition = await this.editionRepo.findOne({
      where: { bookId, format: dto.format },
    });
    // Barcha tayyor CONTENT boblar (order bo'yicha). E-kitob/bir faylли audio = 1 ta.
    const assets = edition
      ? await this.assetRepo.find({
          where: {
            editionId: edition.id,
            kind: AssetKind.CONTENT,
            status: AssetStatus.READY,
          },
          order: { order: 'ASC' },
        })
      : [];
    if (!assets.length) {
      // Kontent hali shifrlanmagan/yuklanmagan — ilova "tayyorlanyapti"
      // deb ko'rsatishi uchun kod beriladi (mobil feedback #12).
      // Ilgari ilova xatoni **matndan** ajratardi, ya'ni til
      // o'zgarishi bilan tekshiruv buzilardi.
      throw new NotFoundException({
        message: 'license.content_not_found',
        code: 'CONTENT_NOT_READY',
      });
    }

    const access = await this.access.resolveAccess(userId, book, dto.format);
    if (!access.allowed) {
      // Obunasi bor-u, bu formatni qamramasa — ilova "obunani kengaytiring"
      // taklifini ko'rsatishi uchun aniq kod beramiz.
      if (access.reason === 'FORMAT_NOT_COVERED') {
        throw new ForbiddenException({
          message: 'license.format_not_covered',
          code: 'SUBSCRIPTION_FORMAT_NOT_COVERED',
        });
      }
      throw new ForbiddenException('license.access_denied');
    }
    const offline = await this.access.resolveOfflineGrant(userId, bookId, dto.format, access);
    if (dto.offline && !offline.allowed) {
      // Ilova yuklab olish tugmasi o'rniga "Obuna bilan oflayn tinglang"
      // taklifini ko'rsatadi; onlayn tinglash ochiq qoladi.
      throw new ForbiddenException({
        message: 'license.offline_requires_subscription',
        code: 'OFFLINE_REQUIRES_SUBSCRIPTION',
      });
    }

    const device = await this.deviceRepo.findOne({
      where: { userId, deviceId: dto.deviceId },
    });
    if (!device) {
      // Qurilma ro'yxatdan o'tmagan — ilova qayta ro'yxatdan
      // o'tkazishi kerak (mobil feedback #12).
      throw new NotFoundException({
        message: 'license.device_not_found',
        code: 'DEVICE_NOT_REGISTERED',
      });
    }
    if (!device.publicKey) {
      throw new BadRequestException('license.device_key_required');
    }

    this.ensureReady();

    // Oflayn huquqi yo'q (bepul audio, obunasiz) — litsenziya faqat
    // onlayn tinglash muddatiga (signed URL bilan bir xil): `offline`
    // bayrog'ini yubormagan (eski yoki o'zgartirilgan) ilova ham kontentni
    // 30 kun saqlab qola olmasin. Qaror serverda.
    const expiresAt = offline.allowed
      ? this.computeExpiry(offline.expiresAt)
      : new Date(Date.now() + this.contentUrlTtl * 1000);
    await this.upsertLicense(userId, bookId, dto.deviceId, expiresAt);

    // Har bob uchun: DEK'ni KEK bilan ochib, qurilma ochiq kaliti bilan o'raymiz.
    const chapters: DeliveryChapterDto[] = [];
    for (const asset of assets) {
      if (!asset.r2Key) continue;
      const dek = this.crypto.unwrapDek({
        wrappedDek: asset.wrappedDek!,
        wrapIv: asset.wrapIv!,
        wrapAuthTag: asset.wrapAuthTag!,
        kekId: asset.kekId!,
      });
      let wrappedKey: string;
      try {
        wrappedKey = this.crypto.wrapDekForDevice(dek, device.publicKey);
      } catch {
        throw new BadRequestException('license.invalid_device_key');
      }
      const url = await this.storage.presignGet(asset.r2Key, this.contentUrlTtl);
      chapters.push({
        order: asset.order,
        title: asset.title,
        url,
        wrappedKey,
        iv: asset.iv!,
        mime: asset.mime,
        durationSeconds: asset.durationSeconds,
      });
    }

    return {
      algo: 'aes-256-ctr',
      chapters,
      toc: edition?.toc ?? null,
      expiresAt,
      urlExpiresIn: this.contentUrlTtl,
    };
  }

  /** Foydalanuvchining faol litsenziyalari (kutubxona: yuklab olingan). */
  async listMine(userId: string): Promise<LicenseView[]> {
    const licenses = await this.licenseRepo.find({
      where: { userId, expiresAt: MoreThan(new Date()) },
      order: { lastIssuedAt: 'DESC' },
    });
    return licenses.map((l) => ({
      bookId: l.bookId,
      deviceId: l.deviceId,
      expiresAt: l.expiresAt,
    }));
  }

  // ── Yordamchilar ────────────────────────────────────────────────

  /** Litsenziya muddati: 30 kun, lekin obuna tugashidan oshmaydi. */
  private computeExpiry(accessExpiresAt: Date | null): Date {
    const cap = new Date(Date.now() + this.licenseDays * DAY_MS);
    if (accessExpiresAt && accessExpiresAt < cap) {
      return accessExpiresAt;
    }
    return cap;
  }

  private async upsertLicense(
    userId: string,
    bookId: string,
    deviceId: string,
    expiresAt: Date,
  ): Promise<void> {
    const existing = await this.licenseRepo.findOne({
      where: { userId, bookId, deviceId },
    });
    const license = existing ?? this.licenseRepo.create({ userId, bookId, deviceId });
    license.expiresAt = expiresAt;
    license.lastIssuedAt = new Date();
    await this.licenseRepo.save(license);
  }

  private ensureReady(): void {
    if (!this.storage.configured) {
      throw new ServiceUnavailableException('storage.not_configured');
    }
    if (!this.crypto.enabled) {
      throw new ServiceUnavailableException('content.encryption_disabled');
    }
  }
}
