import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { actorMap, actorView, userLabel } from './admin-actor';

const user = (over: Partial<User> = {}): User =>
  ({ id: 'u-1', fullName: 'Sherzod Aliyev', phone: '+998901234567', ...over }) as User;

describe('userLabel', () => {
  it('ismni oladi', () => {
    expect(userLabel(user())).toBe('Sherzod Aliyev');
  });

  it("ism yo'q bo'lsa telefon", () => {
    expect(userLabel(user({ fullName: null }))).toBe('+998901234567');
  });

  it("ikkisi ham yo'q bo'lsa ID — jurnalda bo'sh ustun qolmaydi", () => {
    expect(userLabel(user({ fullName: null, phone: null as never }))).toBe('u-1');
  });

  it("faqat bo'shliqdan iborat ism hisobga olinmaydi", () => {
    // `'  '` validatsiyadan (`@Length(2, 120)`) o'tib ketadi;
    // `??` bilan yorliq ko'rinishda bo'sh bo'lib qolardi.
    expect(userLabel(user({ fullName: '   ' }))).toBe('+998901234567');
    expect(userLabel(user({ fullName: '', phone: ' ' as never }))).toBe('u-1');
  });

  it('ustun chegarasiga kesiladi', () => {
    // `audit_logs.entity_label` — varchar(200); kesilmasa butun
    // amal `500` bilan yiqilardi.
    const label = userLabel(user({ fullName: 'a'.repeat(500) }));
    expect(label).toHaveLength(200);
  });
});

describe('actorView', () => {
  it('obyekt qaytaradi', () => {
    expect(actorView(user())).toEqual({ id: 'u-1', fullName: 'Sherzod Aliyev' });
  });

  it("yo'q bo'lsa null", () => {
    expect(actorView(null)).toBeNull();
    expect(actorView(undefined)).toBeNull();
  });

  it("ism yo'q bo'lsa null, `undefined` emas — JSON'da maydon tushib qolmasin", () => {
    expect(actorView(user({ fullName: null }))).toEqual({ id: 'u-1', fullName: null });
  });
});

describe('actorMap', () => {
  const repoWith = (rows: Partial<User>[]) => {
    const find = jest.fn().mockResolvedValue(rows);
    return { repo: { find } as unknown as Repository<User>, find };
  };

  it("bo'sh va null ID'larda bazaga murojaat qilmaydi", async () => {
    const { repo, find } = repoWith([]);

    expect(await actorMap(repo, [])).toEqual(new Map());
    expect(await actorMap(repo, [null, undefined])).toEqual(new Map());
    expect(find).not.toHaveBeenCalled();
  });

  it('takroriy ID bir marta so‘raladi — N+1 bo‘lmaydi', async () => {
    const { repo, find } = repoWith([{ id: 'a-1', fullName: 'Admin' }]);

    await actorMap(repo, ['a-1', 'a-1', 'a-1', null]);

    expect(find).toHaveBeenCalledTimes(1);
    expect(find.mock.calls[0][0].where.id._value).toEqual(['a-1']);
  });

  it("o'chirilgan adminni ham oladi — qaror egasiz qolmasligi kerak", async () => {
    const { repo, find } = repoWith([{ id: 'a-1', fullName: 'Admin' }]);

    await actorMap(repo, ['a-1']);

    expect(find.mock.calls[0][0].withDeleted).toBe(true);
  });

  it('topilmagan ID xaritada bo‘lmaydi', async () => {
    const { repo } = repoWith([{ id: 'a-1', fullName: 'Admin' }]);

    const map = await actorMap(repo, ['a-1', 'a-2']);

    expect(map.get('a-1')).toEqual({ id: 'a-1', fullName: 'Admin' });
    expect(map.get('a-2')).toBeUndefined();
  });
});
