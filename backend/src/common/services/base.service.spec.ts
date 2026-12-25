import { I18nContext } from 'nestjs-i18n';
import { DeepPartial, Repository } from 'typeorm';
import { BaseService } from './base.service';

interface Row {
  id: string;
  fullName: string | null;
  email: string | null;
  language: string | null;
}

class RowService extends BaseService<any> {
  constructor(repo: Repository<any>) {
    super(repo, 'row');
  }
}

/**
 * `update` qisman yangilashi (mobil feedback #5).
 *
 * `class-transformer` DTO'ning barcha e'lon qilingan maydonlarini
 * `undefined` bilan obyektga qo'yadi, shuning uchun bu xulq
 * tasodifiy emas — `PATCH` ning to'g'ri ishlashi shunga bog'liq.
 */
describe('BaseService.update — qisman yangilash', () => {
  let stored: Row;
  let repo: Repository<Row>;
  let service: RowService;

  beforeEach(() => {
    stored = { id: 'r1', fullName: 'Dinmuhammad', email: 'a@b.c', language: 'uz' };
    repo = {
      findOne: jest.fn().mockImplementation(async () => stored),
      save: jest.fn().mockImplementation(async (row: Row) => row),
    } as unknown as Repository<Row>;
    service = new RowService(repo as unknown as Repository<any>);
  });

  it("`undefined` maydon mavjud qiymatni o'chirmaydi", async () => {
    // Klient faqat tilni yubordi; DTO qolganlarini `undefined`
    // bilan olib keladi.
    const dto = {
      fullName: undefined,
      email: undefined,
      language: 'ru',
    } as unknown as DeepPartial<Row>;

    const saved = await service.update('r1', dto);

    expect(saved).toMatchObject({
      fullName: 'Dinmuhammad',
      email: 'a@b.c',
      language: 'ru',
    });
  });

  it('`null` ataylab bo‘shatadi', async () => {
    const saved = await service.update('r1', {
      fullName: null,
    } as unknown as DeepPartial<Row>);

    expect(saved.fullName).toBeNull();
    // Qolganlariga tegilmaydi.
    expect(saved.email).toBe('a@b.c');
  });

  it("bo'sh dto hech narsani o'zgartirmaydi", async () => {
    const saved = await service.update('r1', {} as DeepPartial<Row>);

    expect(saved).toMatchObject({
      fullName: 'Dinmuhammad',
      email: 'a@b.c',
      language: 'uz',
    });
  });
});

/**
 * "Topilmadi" xabari (mobil feedback #22).
 *
 * Resurs nomi tarjima qilinmasa javob aralash tilda chiqardi:
 * `"book topilmadi"`.
 */
describe('BaseService.notFoundMessage — resurs nomi tarjimasi', () => {
  class Probe extends BaseService<any> {
    constructor(resource: string) {
      super({} as Repository<any>, resource);
    }
    message(): string {
      return this.notFoundMessage();
    }
  }

  /** `nestjs-i18n` tarjima topilmasa kalitning o'zini qaytaradi. */
  const mockI18n = (table: Record<string, string>) =>
    jest.spyOn(I18nContext, 'current').mockReturnValue({
      t: (key: string, options?: { args?: Record<string, unknown> }) => {
        const value = table[key];
        if (value === undefined) return key;
        return value.replace('{resource}', String(options?.args?.resource ?? ''));
      },
    } as unknown as I18nContext);

  afterEach(() => jest.restoreAllMocks());

  it('tarjima bor — nom ham tarjima qilinadi', () => {
    mockI18n({
      'common.not_found': '{resource} topilmadi',
      'common.resource.book': 'Kitob',
    });

    expect(new Probe('book').message()).toBe('Kitob topilmadi');
  });

  it("tarjima yo'q — xom nom ishlatiladi, javob buzilmaydi", () => {
    // Yangi resurs qo'shilganda `common.resource.*` hali bo'lmaydi.
    mockI18n({ 'common.not_found': '{resource} topilmadi' });

    expect(new Probe('widget').message()).toBe('widget topilmadi');
  });

  it("i18n konteksti bo'lmasa inglizcha zaxira", () => {
    jest.spyOn(I18nContext, 'current').mockReturnValue(undefined);

    expect(new Probe('book').message()).toBe('book not found');
  });
});
