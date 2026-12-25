import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** AES-256-GCM — yaxlitlik (auth tag) bilan, ya'ni buzilgan yozuv ochilmaydi. */
const ALGO = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
/** Saqlash formati versiyasi — kalit almashtirilsa format o'zgarishi mumkin. */
const FORMAT = 'v1';

/**
 * KEK dan ikki mustaqil kalit ajratiladi (HKDF-SHA256): biri shifrlash,
 * ikkinchisi barmoq izi uchun. Bir kalitni ikki primitivda ishlatish
 * kerak emas — `info` yorliqlari shu yerda qotirilgan, chunki ularning
 * o'zgarishi saqlangan barmoq izlarini **yaroqsiz** qiladi.
 */
const INFO_ENCRYPT = 'falaq:payme:card:enc:v1';
const INFO_FINGERPRINT = 'falaq:payme:card:fp:v1';

/** HKDF — KEK dan maqsadga xos 32 baytlik kalit. */
function deriveKey(kek: Buffer, info: string): Buffer {
  return Buffer.from(hkdfSync('sha256', kek, Buffer.alloc(0), info, KEY_BYTES));
}

/**
 * Payme karta tokenini **bazada shifrlangan** holda saqlash.
 *
 * Nega kerak: Payme tokeni — to'lov huquqi. U bilan kartadan pul yechish
 * mumkin, ya'ni token parol kuchida. Baza dumpi (zaxira, loglar, `pg_dump`)
 * oqib ketsa, ochiq token butun obunachilar bazasidan pul yechish imkonini
 * berardi. Shuning uchun token alohida kalit (`PAYME_CARD_KEK`) bilan
 * shifrlanadi va kalit bazaga hech qachon tushmaydi.
 *
 * Nega `CONTENT_MASTER_KEK` emas: kalitlarni ajratish. Kontent kaliti va
 * to'lov kaliti bir-biridan mustaqil almashtiriladi va birining oqishi
 * ikkinchisini ochmaydi. Shu sababdan shifrlash va barmoq izi kalitlari
 * ham KEK dan **alohida** ajratiladi (HKDF), bitta kalit ikki primitivda
 * ishlatilmaydi.
 */
@Injectable()
export class CardTokenCipher {
  private readonly logger = new Logger(CardTokenCipher.name);
  private readonly encryptKey: Buffer | null;
  private readonly fingerprintKey: Buffer | null;

  constructor(config: ConfigService) {
    const raw = config.get<string>('payme.subscribe.cardKek');
    let key: Buffer | null = null;
    if (raw) {
      const buf = Buffer.from(raw, 'base64');
      if (buf.length !== KEY_BYTES) {
        this.logger.error(
          `PAYME_CARD_KEK noto'g'ri uzunlik (${buf.length}B, 32B kerak) — karta saqlash o'chiq.`,
        );
      } else {
        key = buf;
      }
    }
    this.encryptKey = key ? deriveKey(key, INFO_ENCRYPT) : null;
    this.fingerprintKey = key ? deriveKey(key, INFO_FINGERPRINT) : null;
  }

  /** Kalit bor va to'g'ri — kartalarni saqlash mumkinligini bildiradi. */
  get enabled(): boolean {
    return this.encryptKey !== null;
  }

  /** Tokenni shifrlaydi. Natija: `v1.<iv>.<authTag>.<ciphertext>` (base64url'siz base64). */
  encrypt(token: string): string {
    const key = this.requireKey(this.encryptKey);
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGO, key, iv);
    const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    return [
      FORMAT,
      iv.toString('base64'),
      cipher.getAuthTag().toString('base64'),
      ciphertext.toString('base64'),
    ].join('.');
  }

  /**
   * Shifrlangan tokenni ochadi. Format noto'g'ri yoki auth tag mos kelmasa
   * xato tashlaydi — ya'ni buzilgan yozuv bilan to'lovga urinilmaydi.
   */
  decrypt(blob: string): string {
    const key = this.requireKey(this.encryptKey);
    const parts = blob.split('.');
    if (parts.length !== 4 || parts[0] !== FORMAT) {
      throw new Error('payme.card_token_corrupt');
    }
    const [, ivB64, tagB64, dataB64] = parts;
    const decipher = createDecipheriv(ALGO, key, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }

  /**
   * Token barmoq izi — bir xil kartani ikki marta saqlamaslik uchun.
   *
   * HMAC (nafaqat SHA-256): shifrlangan ustun bilan birga barmoq izi ham
   * oqib ketsa, kalitsiz uni biror tokenga **moslashtirib bo'lmaydi**.
   * Shifrlangan qiymatning o'zi bo'yicha qidirib bo'lmaydi — har yozuvda
   * IV tasodifiy, ya'ni bir token har marta boshqacha shifrlanadi.
   */
  fingerprint(token: string): string {
    return createHmac('sha256', this.requireKey(this.fingerprintKey))
      .update(token, 'utf8')
      .digest('base64');
  }

  private requireKey(key: Buffer | null): Buffer {
    if (!key) {
      throw new Error('payme.card_storage_disabled');
    }
    return key;
  }
}
