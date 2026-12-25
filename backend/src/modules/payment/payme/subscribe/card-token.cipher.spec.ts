import { randomBytes } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { CardTokenCipher } from './card-token.cipher';

function cipherWith(kek: string | undefined): CardTokenCipher {
  const config = { get: (key: string) => (key === 'payme.subscribe.cardKek' ? kek : undefined) };
  return new CardTokenCipher(config as unknown as ConfigService);
}

const KEK = randomBytes(32).toString('base64');
const TOKEN = 'NTg1Yjc4OWMyYWJiNWNhYTMxMDc5YTE0X3hCdGVzdHRva2Vu';

describe('CardTokenCipher', () => {
  it("kalit berilmasa o'chiq bo'ladi", () => {
    expect(cipherWith(undefined).enabled).toBe(false);
  });

  it("kalit uzunligi 32 bayt bo'lmasa o'chiq bo'ladi", () => {
    expect(cipherWith(randomBytes(16).toString('base64')).enabled).toBe(false);
  });

  it('shifrlab ochadi', () => {
    const cipher = cipherWith(KEK);
    expect(cipher.enabled).toBe(true);
    expect(cipher.decrypt(cipher.encrypt(TOKEN))).toBe(TOKEN);
  });

  it('bir xil token har marta boshqacha shifrlanadi (IV tasodifiy)', () => {
    const cipher = cipherWith(KEK);
    // Aks holda shifrlangan ustun bo'yicha "kim qaysi kartani ishlatadi"
    // deb solishtirish mumkin bo'lardi.
    expect(cipher.encrypt(TOKEN)).not.toBe(cipher.encrypt(TOKEN));
  });

  it("shifrlangan matnda token ochiq ko'rinmaydi", () => {
    expect(cipherWith(KEK).encrypt(TOKEN)).not.toContain(TOKEN);
  });

  it('buzilgan yozuv ochilmaydi (auth tag)', () => {
    const cipher = cipherWith(KEK);
    const parts = cipher.encrypt(TOKEN).split('.');
    const data = Buffer.from(parts[3], 'base64');
    data[0] ^= 0xff;
    parts[3] = data.toString('base64');
    expect(() => cipher.decrypt(parts.join('.'))).toThrow();
  });

  it('boshqa kalit bilan ochilmaydi', () => {
    const blob = cipherWith(KEK).encrypt(TOKEN);
    expect(() => cipherWith(randomBytes(32).toString('base64')).decrypt(blob)).toThrow();
  });

  it("format noto'g'ri bo'lsa aniq xato beradi", () => {
    expect(() => cipherWith(KEK).decrypt('v2.a.b.c')).toThrow('payme.card_token_corrupt');
    expect(() => cipherWith(KEK).decrypt('shunchaki-matn')).toThrow('payme.card_token_corrupt');
  });

  it('kalitsiz shifrlashga urinish aniq xato beradi', () => {
    expect(() => cipherWith(undefined).encrypt(TOKEN)).toThrow('payme.card_storage_disabled');
  });

  it('barmoq izi barqaror va tokenga bog`liq', () => {
    const cipher = cipherWith(KEK);
    expect(cipher.fingerprint(TOKEN)).toBe(cipher.fingerprint(TOKEN));
    expect(cipher.fingerprint(TOKEN)).not.toBe(cipher.fingerprint(`${TOKEN}x`));
    // Barmoq izi tokenni oshkor qilmaydi.
    expect(cipher.fingerprint(TOKEN)).not.toContain(TOKEN);
  });

  it('barmoq izi kalitga bog`liq (HMAC, nafaqat SHA-256)', () => {
    const other = cipherWith(randomBytes(32).toString('base64'));
    expect(cipherWith(KEK).fingerprint(TOKEN)).not.toBe(other.fingerprint(TOKEN));
  });

  it("barmoq izi ustun uzunligiga (64) sig'adi", () => {
    expect(cipherWith(KEK).fingerprint(TOKEN).length).toBeLessThanOrEqual(64);
  });
});
