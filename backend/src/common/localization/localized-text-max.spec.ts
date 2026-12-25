import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { LocalizedTextMax } from './localized-text-max';

describe('LocalizedTextMax', () => {
  const check = (max: number, value: unknown) =>
    validateSync(plainToInstance(LocalizedTextMax(max), value) as object);

  it('uz majburiy', () => {
    expect(check(80, { ru: 'Серия' })).not.toHaveLength(0);
  });

  it("uz bo'sh bo'lsa rad etiladi", () => {
    expect(check(80, { uz: '' })).not.toHaveLength(0);
  });

  it("chegaradagi matn o'tadi", () => {
    expect(check(10, { uz: '1234567890' })).toHaveLength(0);
  });

  it('chegaradan uzun matn rad etiladi', () => {
    expect(check(10, { uz: '12345678901' })).not.toHaveLength(0);
  });

  // Chegara har tilga alohida qo'llanadi: ruscha tarjima odatda
  // uzunroq bo'ladi va u ham kartaga sig'ishi kerak.
  it("qo'shimcha til ham cheklanadi", () => {
    expect(check(5, { uz: 'qisqa', ru: 'juda uzun matn' })).not.toHaveLength(0);
  });

  it('ixtiyoriy tillar berilmasa ham yaroqli', () => {
    expect(check(80, { uz: 'Binafsha' })).toHaveLength(0);
  });

  // Har chaqiruvda yangi class yaratilsa, Swagger bir xil nomli o'nlab
  // sxema qayd qilardi.
  it('bir xil chegara uchun bitta class qaytadi', () => {
    expect(LocalizedTextMax(80)).toBe(LocalizedTextMax(80));
    expect(LocalizedTextMax(80)).not.toBe(LocalizedTextMax(24));
  });

  it("class nomi chegarani ko'rsatadi", () => {
    expect(LocalizedTextMax(24).name).toBe('LocalizedText24');
  });
});
