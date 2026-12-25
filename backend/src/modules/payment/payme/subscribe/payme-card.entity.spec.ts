import { getMetadataArgsStorage } from 'typeorm';
import { PaymeCard } from './payme-card.entity';

/**
 * Entity metadata'sidagi indekslarni qotiradi.
 *
 * Nega test kerak: ikki partial unique indeks **butunlik** cheklovi
 * (bir token bir marta, bir foydalanuvchida bitta standart karta), lekin
 * TypeORM metadata'da e'lon qilinmagan indeksni `DB_SYNCHRONIZE=true`
 * da **tushirib yuboradi** — o'shanda ikki standart karta paydo bo'lib,
 * avto-yangilash qaysi birini olishini bilmasdi. Nomlar va `where`
 * shartlari migratsiyadagi (`1797700000000-AddPaymeCards`) bilan
 * so'zma-so'z bir xil bo'lishi kerak, aks holda `migration:generate`
 * ularni "qayta nomlash" deb ko'rsatardi.
 */
describe('PaymeCard entity metadata', () => {
  const indices = getMetadataArgsStorage().indices.filter((index) => index.target === PaymeCard);

  function byName(name: string) {
    return indices.find((index) => index.name === name);
  }

  it("foydalanuvchi bo'yicha indeks e'lon qilingan", () => {
    const index = byName('IDX_payme_cards_user');
    expect(index).toBeDefined();
    expect(index?.columns).toEqual(['userId']);
    expect(index?.unique).toBeFalsy();
  });

  it('token takrorlanmasligi partial unique indeks bilan', () => {
    const index = byName('UQ_payme_cards_token');
    expect(index?.columns).toEqual(['userId', 'tokenFingerprint']);
    expect(index?.unique).toBe(true);
    // Partial: o'chirilgan karta token yo'lini band qilmasligi kerak.
    expect(index?.where).toBe('deleted_at IS NULL');
  });

  it('bir foydalanuvchida bitta standart karta — partial unique indeks bilan', () => {
    const index = byName('UQ_payme_cards_default');
    expect(index?.columns).toEqual(['userId']);
    expect(index?.unique).toBe(true);
    expect(index?.where).toBe('"isDefault" = true AND deleted_at IS NULL');
  });

  it("FK nomi migratsiyadagi bilan bir xil (ikkinchi FK qo'shilmasin)", () => {
    const join = getMetadataArgsStorage().joinColumns.find(
      (column) => column.target === PaymeCard && column.name === 'userId',
    );
    expect(join?.foreignKeyConstraintName).toBe('FK_payme_cards_user');
  });

  it("karta raqami (PAN) uchun ustun yo'q", () => {
    // Arxitektura qarori: PAN ilovadan to'g'ridan Payme'ga ketadi.
    const columns = getMetadataArgsStorage()
      .columns.filter((column) => column.target === PaymeCard)
      .map((column) => column.propertyName);
    expect(columns).not.toContain('cardNumber');
    expect(columns).not.toContain('pan');
    expect(columns).toContain('maskedNumber');
    expect(columns).toContain('encryptedToken');
    // Ochiq token ustuni ham bo'lmasligi kerak.
    expect(columns).not.toContain('token');
  });
});
