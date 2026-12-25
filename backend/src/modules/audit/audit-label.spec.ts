import { auditLabel } from './audit-label';

describe('auditLabel', () => {
  const id = '5c2f0f3a-0000-4000-8000-000000000001';

  it("o'zbekcha nomni oladi", () => {
    expect(auditLabel({ uz: 'Yosh yigitga nasihat', ru: 'Совет' }, id)).toBe(
      'Yosh yigitga nasihat',
    );
  });

  it("o'zbekchasi bo'lmasa mavjud tilga tushadi", () => {
    expect(auditLabel({ ru: 'Совет юноше' } as never, id)).toBe('Совет юноше');
  });

  it("nom yo'q bo'lsa ID — jurnalda bo'sh ustun qolmaydi", () => {
    expect(auditLabel(null, id)).toBe(id);
    expect(auditLabel(undefined, id)).toBe(id);
    expect(auditLabel({} as never, id)).toBe(id);
  });

  it("faqat bo'shliqdan iborat nom hisobga olinmaydi", () => {
    expect(auditLabel({ uz: '   ' }, id)).toBe(id);
  });

  it('ustun chegarasiga kesiladi', () => {
    expect(auditLabel({ uz: 'a'.repeat(500) }, id)).toHaveLength(200);
  });
});
