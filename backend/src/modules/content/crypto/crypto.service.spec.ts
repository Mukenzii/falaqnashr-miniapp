import { constants, generateKeyPairSync, privateDecrypt, randomBytes } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { CryptoService } from './crypto.service';

/** KEK qiymatini beradigan soxta ConfigService. */
function configWith(masterKek?: string): ConfigService {
  return {
    get: (key: string) =>
      key === 'content.masterKek' ? masterKek : key === 'content.kekId' ? 'v1' : undefined,
  } as unknown as ConfigService;
}

describe('CryptoService', () => {
  const kek = randomBytes(32).toString('base64');

  it("KEK berilganda yoqilgan, berilmaganda o'chiq bo'ladi", () => {
    expect(new CryptoService(configWith(kek)).enabled).toBe(true);
    expect(new CryptoService(configWith()).enabled).toBe(false);
  });

  it("noto'g'ri uzunlikdagi KEK o'chiq holatda qoldiradi", () => {
    const short = randomBytes(16).toString('base64');
    expect(new CryptoService(configWith(short)).enabled).toBe(false);
  });

  it('wrap → unwrap DEK aynan qaytaradi', () => {
    const svc = new CryptoService(configWith(kek));
    const dek = svc.generateDek();
    const wrapped = svc.unwrapDek(svc.wrapDek(dek));
    expect(wrapped.equals(dek)).toBe(true);
  });

  it("buzilgan auth tag unwrap'da xato beradi (yaxlitlik)", () => {
    const svc = new CryptoService(configWith(kek));
    const w = svc.wrapDek(svc.generateDek());
    const badTag = Buffer.from(w.wrapAuthTag, 'base64');
    badTag[0] ^= 0xff;
    expect(() => svc.unwrapDek({ ...w, wrapAuthTag: badTag.toString('base64') })).toThrow();
  });

  it('CTR shifrlash → ochish original baytni qaytaradi', () => {
    const svc = new CryptoService(configWith(kek));
    const dek = svc.generateDek();
    const iv = svc.generateContentIv();
    const plain = randomBytes(10_000);

    const cipher = svc.createContentCipher(dek, iv);
    const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
    expect(encrypted.equals(plain)).toBe(false);

    const decipher = svc.createContentDecipher(dek, iv);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    expect(decrypted.equals(plain)).toBe(true);
  });

  it("shifrlash o'chiq bo'lsa wrap xato beradi", () => {
    const svc = new CryptoService(configWith());
    expect(() => svc.wrapDek(svc.generateDek())).toThrow();
  });

  it("qurilma RSA kaliti bilan o'rash → maxfiy kalit bilan ochish DEK'ni qaytaradi", () => {
    const svc = new CryptoService(configWith(kek));
    const { publicKey, privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const dek = svc.generateDek();

    const wrapped = svc.wrapDekForDevice(dek, publicKey);
    const unwrapped = privateDecrypt(
      {
        key: privateKey,
        padding: constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256',
      },
      Buffer.from(wrapped, 'base64'),
    );
    expect(unwrapped.equals(dek)).toBe(true);
  });
});
