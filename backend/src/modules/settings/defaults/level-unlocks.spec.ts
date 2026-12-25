import { DEFAULT_LEVELS } from '@modules/gamification/level-rules';
import { AVATARS_DEFAULT } from './avatars.defaults';
import { LEVELS_DEFAULT } from './gamification.defaults';

/**
 * D9-3 (mobil feedback §2.1): daraja ochadigan narsalar
 * **avatar/ramka katalogidan hosila**.
 *
 * Nega test: ikki ro'yxat ajralib ketsa, daraja oynasidagi
 * "OCHILDI" ro'yxati katalogda yo'q narsani va'da qilar yoki
 * ochilgan avatar hech qayerda ko'rinmasdi.
 */
describe('levels[].unlocks — katalogdan hosila', () => {
  const levelOf = (n: number) => LEVELS_DEFAULT.find((l) => l.number === n)!;

  it("har bir darajadagi `LEVEL` avatarlari ro'yxatda hisobga olinadi", () => {
    for (const level of DEFAULT_LEVELS) {
      const expected = AVATARS_DEFAULT.avatars.filter(
        (a) => a.unlockType === 'LEVEL' && a.unlockLevel === level.number,
      ).length;
      const entry = levelOf(level.number).unlocks.find((u) => u.type === 'AVATAR');

      if (expected === 0) {
        expect(entry).toBeUndefined();
      } else {
        expect(entry?.title.uz ?? '').toContain(String(expected));
      }
    }
  });

  it("har bir `LEVEL` ramkasi alohida qator bo'ladi", () => {
    for (const level of DEFAULT_LEVELS) {
      const frames = AVATARS_DEFAULT.frames.filter(
        (f) => f.unlockType === 'LEVEL' && f.unlockLevel === level.number,
      );
      const entries = levelOf(level.number).unlocks.filter((u) => u.type === 'FRAME');

      expect(entries).toHaveLength(frames.length);
      for (const frame of frames) {
        expect(entries.some((e) => e.title.uz === frame.name.uz)).toBe(true);
      }
    }
  });

  /** Dizayn va mukofotlar yo'li 300 yong'oqda 2 avatar va'da qiladi. */
  it('2-daraja ikki maskot avatarini ochadi', () => {
    const level2 = levelOf(2);

    expect(level2.minAcorns).toBe(300);
    expect(level2.unlocks).toHaveLength(1);
    expect(level2.unlocks[0]).toMatchObject({ type: 'AVATAR' });
    expect(level2.unlocks[0].title.uz).toBe('2 ta yangi maskot avatari');
  });

  it('3-daraja ramka va avatarlarni ochadi (feedback: `FRAME` + `AVATAR`)', () => {
    const types = levelOf(3).unlocks.map((u) => u.type);

    expect(types).toContain('AVATAR');
    expect(types).toContain('FRAME');
  });

  it('1-darajada hech narsa ochilmaydi', () => {
    expect(levelOf(1).unlocks).toEqual([]);
  });

  describe('avatar qulflari', () => {
    it('boshidan faqat `OLMAXON` ochiq', () => {
      const open = AVATARS_DEFAULT.avatars.filter((a) => a.unlockType === 'DEFAULT');

      expect(open.map((a) => a.code)).toEqual(['OLMAXON']);
    });

    it('`KITOBXON` va `BOGBON` 2-darajada ochiladi', () => {
      for (const code of ['KITOBXON', 'BOGBON']) {
        const avatar = AVATARS_DEFAULT.avatars.find((a) => a.code === code)!;
        expect(avatar.unlockType).toBe('LEVEL');
        expect(avatar.unlockLevel).toBe(2);
      }
    });

    /**
     * `AVATARS_KITOBXON` sovg'asi **qoladi** (ko'rsatish uchun), lekin
     * ochish darajada bo'ladi — avatarni ikki marta "berish" shart
     * emas. Ikkisi ham 300 yong'oqda ishlaydi.
     */
    it("mukofotlar yo'lidagi avatar paketi 2-daraja bilan bir vaqtda", () => {
      expect(levelOf(2).minAcorns).toBe(300);
    });
  });

  describe('matn son bilan kelishadi (#19 naqshi)', () => {
    /**
     * Qoidaning o'zi `plural.spec.ts` da tekshiriladi; bu yerda
     * faqat **katalogdan chiqqan** matn son bilan kelishishini
     * ko'ramiz. Bitta avatarli daraja bo'lmasa test o'tkazib
     * yuboriladi — aks holda katalog tahriri qoidaga aloqasi
     * yo'q holda testni yiqitardi.
     */
    it('bitta avatar ochiladigan darajada ruscha birlik shakli', () => {
      const single = LEVELS_DEFAULT.flatMap((l) => l.unlocks).find(
        (u) => u.type === 'AVATAR' && (u.title.uz ?? '').startsWith('1 '),
      );
      if (!single) return;

      expect(single.title.ru).toBe('1 новый аватар-маскот');
      expect(single.title.en).toBe('1 new mascot avatar');
    });

    it('ramka ochilishida `refId` — katalog kodi', () => {
      const frames = LEVELS_DEFAULT.flatMap((l) => l.unlocks).filter((u) => u.type === 'FRAME');

      expect(frames.length).toBeGreaterThan(0);
      for (const frame of frames) {
        // Ilova ramkani tarjima qilinadigan nomi orqali emas, kod
        // orqali topishi kerak.
        expect(AVATARS_DEFAULT.frames.some((f) => f.code === frame.refId)).toBe(true);
      }
    });

    it("har bir ochilish matni to'rt tilda", () => {
      for (const unlock of LEVELS_DEFAULT.flatMap((l) => l.unlocks)) {
        for (const lang of ['uz', 'uz-Cyrl', 'ru', 'en'] as const) {
          expect(unlock.title[lang]).toBeTruthy();
        }
      }
    });
  });
});
