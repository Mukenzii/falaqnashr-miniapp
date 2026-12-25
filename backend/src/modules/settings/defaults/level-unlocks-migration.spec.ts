import {
  changedLevels,
  LEVEL_UNLOCKS_WITH_REF_IDS,
  LEVEL_UNLOCKS_WITHOUT_REF_IDS,
} from '@database/level-unlocks.data';
import { LEVELS_DEFAULT } from './gamification.defaults';

/**
 * Migratsiya konstantalari **defaults bilan bir xil** bo'lishi kerak.
 *
 * Nega test: `refId` ko'rib chiqishdan keyin faqat defaults'ga
 * qo'shilgan, migratsiya konstantasi esa qayta generatsiya
 * qilinmagan edi. Natijada `seed:settings` bilan urug'langan muhit
 * va migratsiya qilingan muhit `levels[].unlocks` da farq qilardi —
 * mobil bitta muhitda `refId` ni oladi, boshqasida `null` ni.
 *
 * Migratsiya konstantasi **muzlatilgan nusxa** (bajarilgan
 * migratsiya tahrirlanmaydi), shuning uchun ularni birga ushlab
 * turadigan narsa shu test.
 */
describe("migratsiya konstantalari defaults'dan ajralmaydi", () => {
  /** Defaults'dagi `levels` ni migratsiya ko'rinishiga keltiradi. */
  const fromDefaults = (): Record<string, unknown> =>
    Object.fromEntries(
      LEVELS_DEFAULT.filter((level) => level.unlocks.length > 0).map((level) => [
        String(level.number),
        level.unlocks,
      ]),
    );

  const stripRefIds = (value: unknown): unknown =>
    JSON.parse(JSON.stringify(value, (key, inner) => (key === 'refId' ? undefined : inner)));

  it("1797200000000 ning 'keyingi' holati defaults bilan bir xil", () => {
    expect(LEVEL_UNLOCKS_WITH_REF_IDS).toEqual(fromDefaults());
  });

  it('1797100000000 yozgani faqat `refId` bilan farq qiladi', () => {
    // `from` xaritasi — o'sha migratsiyaning o'z konstantasi. Agar u
    // tahrirlansa (tarixiy migratsiyani o'zgartirish), guard tushmay
    // qolib, bu test yiqiladi.
    expect(stripRefIds(LEVEL_UNLOCKS_WITHOUT_REF_IDS)).toEqual(
      stripRefIds(LEVEL_UNLOCKS_WITH_REF_IDS),
    );

    for (const unlocks of Object.values(LEVEL_UNLOCKS_WITHOUT_REF_IDS) as { refId: unknown }[][]) {
      for (const unlock of unlocks) expect(unlock.refId).toBeNull();
    }
  });

  it("guard faqat haqiqatan o'zgaradigan darajani ushlaydi", () => {
    const { from, to } = changedLevels();

    // Ramkasiz darajalar ikki xaritada bir xil — guardga kirmasligi
    // kerak, aks holda migratsiya hech narsa o'zgartirmasa ham
    // `configVersion` ni oshirardi va mobil butun konfigni bekorga
    // qayta yuklardi.
    //
    // `toEqual` kalit tartibini hisobga olmaydi — xuddi Postgres
    // `jsonb` kabi. Ilgari `JSON.stringify` bilan taqqoslanib,
    // tartibi boshqa bo'lgan **bir xil** darajalar ham guardga
    // tushib qolgandi.
    for (const [level, before] of Object.entries(LEVEL_UNLOCKS_WITHOUT_REF_IDS)) {
      const after = LEVEL_UNLOCKS_WITH_REF_IDS[level];
      let identical = true;
      try {
        expect(before).toEqual(after);
      } catch {
        identical = false;
      }

      if (identical) {
        expect(from).not.toHaveProperty(level);
      } else {
        expect(from[level]).toEqual(before);
        expect(to[level]).toEqual(after);
      }
    }

    expect(Object.keys(to)).toEqual(Object.keys(from));
    expect(Object.keys(from).length).toBeGreaterThan(0);
  });
});
