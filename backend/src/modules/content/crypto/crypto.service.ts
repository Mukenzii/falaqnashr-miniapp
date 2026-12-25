import {
  Cipher,
  Decipher,
  constants,
  createCipheriv,
  createDecipheriv,
  publicEncrypt,
  randomBytes,
} from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Kontent shifrlash algoritmi — CTR audio surish (HTTP Range) uchun seekable. */
const CONTENT_ALGO = 'aes-256-ctr';
/** DEK'ni o'rash (wrap) algoritmi — GCM yaxlitlikni (auth tag) ta'minlaydi. */
const WRAP_ALGO = 'aes-256-gcm';

const DEK_BYTES = 32; // AES-256
const CONTENT_IV_BYTES = 16; // CTR blok hajmi
const WRAP_IV_BYTES = 12; // GCM tavsiya etilgan nonce

/** O'ralgan DEK — bazada saqlanadigan maxfiy bo'laklar (hammasi base64). */
export interface WrappedDek {
  wrappedDek: string;
  wrapIv: string;
  wrapAuthTag: string;
  kekId: string;
}

/**
 * Envelope encryption yadrosi (tashqi kutubxonasiz, Node `crypto`).
 *
 * Har fayl o'z DEK'i (Data-Encryption-Key) bilan AES-256-CTR'da shifrlanadi.
 * DEK esa master KEK (Key-Encryption-Key) bilan AES-256-GCM'da o'raladi va
 * faqat o'ralgan ko'rinishda saqlanadi. KEK config'dan (`CONTENT_MASTER_KEK`)
 * keladi va bazaga hech qachon tushmaydi. KMS/Vault'ga keyin ko'chirish uchun
 * KEK'ni shu yagona joydan olamiz.
 */
@Injectable()
export class CryptoService {
  private readonly logger = new Logger(CryptoService.name);
  private readonly kek: Buffer | null;
  private readonly kekId: string;

  constructor(config: ConfigService) {
    const raw = config.get<string>('content.masterKek');
    this.kekId = config.get<string>('content.kekId') ?? 'v1';

    let kek: Buffer | null = null;
    if (raw) {
      const buf = Buffer.from(raw, 'base64');
      if (buf.length !== DEK_BYTES) {
        // Noto'g'ri uzunlik — shifrlashni o'chiramiz (ishga tushirishni buzmaymiz),
        // lekin aniq ogohlantiramiz. CONTENT_MASTER_KEK aniq 32 bayt bo'lishi shart.
        this.logger.error(
          `CONTENT_MASTER_KEK noto'g'ri uzunlik (${buf.length}B, 32B kerak) — shifrlash o'chiq.`,
        );
      } else {
        kek = buf;
      }
    } else {
      this.logger.warn("CONTENT_MASTER_KEK berilmagan — kontent shifrlash o'chiq (faqat dev/CI).");
    }
    this.kek = kek;
  }

  /** KEK mavjud va to'g'ri — shifrlash/qayta ishlash mumkinligini bildiradi. */
  get enabled(): boolean {
    return this.kek !== null;
  }

  /** Yangi tasodifiy DEK (32 bayt). */
  generateDek(): Buffer {
    return randomBytes(DEK_BYTES);
  }

  /** Yangi tasodifiy kontent IV (16 bayt, CTR). */
  generateContentIv(): Buffer {
    return randomBytes(CONTENT_IV_BYTES);
  }

  /** Kontentni shifrlash uchun CTR cipher oqimi. */
  createContentCipher(dek: Buffer, iv: Buffer): Cipher {
    return createCipheriv(CONTENT_ALGO, dek, iv);
  }

  /** Kontentni ochish uchun CTR decipher oqimi (3-bosqich delivery uchun tayyor). */
  createContentDecipher(dek: Buffer, iv: Buffer): Decipher {
    return createDecipheriv(CONTENT_ALGO, dek, iv);
  }

  /** DEK'ni master KEK bilan o'raydi (AES-256-GCM). */
  wrapDek(dek: Buffer): WrappedDek {
    const kek = this.requireKek();
    const iv = randomBytes(WRAP_IV_BYTES);
    const cipher = createCipheriv(WRAP_ALGO, kek, iv);
    const wrapped = Buffer.concat([cipher.update(dek), cipher.final()]);
    return {
      wrappedDek: wrapped.toString('base64'),
      wrapIv: iv.toString('base64'),
      wrapAuthTag: cipher.getAuthTag().toString('base64'),
      kekId: this.kekId,
    };
  }

  /**
   * O'ralgan DEK'ni ochadi (auth tag yaxlitligini tekshiradi). Bepul preview
   * kalitini berishda va 3-bosqich delivery'da ishlatiladi.
   */
  unwrapDek(input: WrappedDek): Buffer {
    const kek = this.requireKek();
    const decipher = createDecipheriv(WRAP_ALGO, kek, Buffer.from(input.wrapIv, 'base64'));
    decipher.setAuthTag(Buffer.from(input.wrapAuthTag, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(input.wrappedDek, 'base64')),
      decipher.final(),
    ]);
  }

  /**
   * DEK'ni qurilmaning RSA ochiq kaliti bilan o'raydi (RSA-OAEP / SHA-256).
   * Faqat o'sha qurilma maxfiy kaliti bilan ocha oladi — litsenziya delivery'da
   * har qurilma uchun alohida o'raladi. KEK bu yerda ishtirok etmaydi.
   */
  wrapDekForDevice(dek: Buffer, publicKeyPem: string): string {
    const wrapped = publicEncrypt(
      {
        key: publicKeyPem,
        padding: constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256',
      },
      dek,
    );
    return wrapped.toString('base64');
  }

  private requireKek(): Buffer {
    if (!this.kek) {
      throw new Error('content.encryption_disabled');
    }
    return this.kek;
  }
}
