import { LocalizedText, enPlural, ruPlural } from '@common/localization';
import { DEFAULT_ANTI_CHEAT } from '@modules/gamification/anti-cheat';
import { DEFAULT_EARN_RULES } from '@modules/gamification/earn-rules';
import { DEFAULT_LEVELS, LevelUnlock } from '@modules/gamification/level-rules';
import { DEFAULT_STREAK_RULES } from '@modules/gamification/streak-settings';
// **To'g'ridan-to'g'ri import** (`./index` orqali emas) va
// `avatars.defaults.ts` hech narsa import qilmaydi — shuning uchun
// `AVATARS_DEFAULT` modul yuklanganda to'liq tayyor bo'ladi. Agar
// kimdir `avatars.defaults.ts` ga shu fayldan yoki `./index` dan
// import qo'shsa, aylanma bog'liqlik paydo bo'lar va ilova
// ko'tarilishda `undefined` bilan yiqilardi.
import { AVATARS_DEFAULT } from './avatars.defaults';

/**
 * Gamifikatsiya sozlamalarining standart qiymatlari
 * (`docs/v2/v2-api/gamification-catalog.md`, `gamification-core.md`).
 *
 * Qiymatlar **ish vaqtidagi tahlilchilar bilan bir manbadan**
 * olinadi (`DEFAULT_*` konstantalari): seed va zaxira qiymatlar
 * ajralib qolsa, admin hech narsa o'zgartirmagan holatda ham
 * ikki xil xulq bo'lardi.
 */

/** `antiCheat` — faqat server (vaqt qoidalari, §4.4). */
export const ANTI_CHEAT_DEFAULT = DEFAULT_ANTI_CHEAT;

/** `earnRules` — massiv shaklida saqlanadi (D1). */
export const EARN_RULES_DEFAULT = Object.values(DEFAULT_EARN_RULES);

/** `streak` — seriya va muzlatgich (§8). */
export const STREAK_DEFAULT = DEFAULT_STREAK_RULES;

/**
 * Daraja ochadigan narsalar — **avatar/ramka katalogidan hosila**
 * (D9-3, mobil feedback §2.1).
 *
 * Nega hosila, qo'lda yozilmagan: ikki ro'yxat ajralib ketsa,
 * daraja oynasidagi "OCHILDI" ro'yxati katalogda yo'q narsani
 * va'da qilar yoki teskarisi — ochilgan avatar hech qayerda
 * ko'rinmasdi. Admin keyin ikkalasini ham tahrirlay oladi.
 *
 * Sarlavha **jamlangan** ("2 ta yangi maskot avatari"), har
 * element uchun alohida qator emas: dizayndagi matn shunday va
 * qaysi avatarlar ochilganini ilova `avatars[].unlockLevel` dan
 * o'zi biladi.
 */
function unlocksForLevel(level: number): LevelUnlock[] {
  const avatars = AVATARS_DEFAULT.avatars.filter(
    (avatar) => avatar.unlockType === 'LEVEL' && avatar.unlockLevel === level,
  );
  const frames = AVATARS_DEFAULT.frames.filter(
    (frame) => frame.unlockType === 'LEVEL' && frame.unlockLevel === level,
  );

  const unlocks: LevelUnlock[] = [];
  if (avatars.length) {
    unlocks.push({
      // `refId: null` — jamlangan qator, bitta kodga tegishli emas.
      // Ilova qaysi avatarlar ochilganini `avatars[].unlockLevel`
      // dan o'zi topadi.
      refId: null,
      type: 'AVATAR',
      title: avatarTitle(avatars.length),
    });
  }
  for (const frame of frames) {
    // Ramkalar sanoqli, nomi bilan ko'rsatiladi. `refId` —
    // katalogdagi kod: ilova ramkani nomi (tarjima qilinadigan
    // matn) orqali emas, kod orqali topa oladi.
    unlocks.push({ type: 'FRAME', refId: frame.code, title: frame.name });
  }
  return unlocks;
}

/**
 * "N ta yangi maskot avatari" — to'rt tilda.
 *
 * Ruscha va inglizcha **son bilan kelishadi** (`ruPlural`): bitta
 * avatar ochiladigan darajada "1 новых аватара" chiqib qolmasin
 * (mobil feedback #19 dagi xatoning aynan o'zi).
 */
function avatarTitle(count: number): LocalizedText {
  return {
    uz: `${count} ta yangi maskot avatari`,
    'uz-Cyrl': `${count} та янги маскот аватари`,
    ru: `${count} ${ruPlural(count, 'новый аватар-маскот', 'новых аватара-маскота', 'новых аватаров-маскотов')}`,
    en: `${count} ${enPlural(count, 'new mascot avatar', 'new mascot avatars')}`,
  };
}

/** `levels` — Q1 chegaralari: 0 · 300 · 1 500 · 3 000 · 15 000. */
export const LEVELS_DEFAULT = DEFAULT_LEVELS.map((level) => ({
  number: level.number,
  code: level.code,
  name: level.name,
  minAcorns: level.minAcorns,
  iconUrl: null,
  color: null,
  unlockDescription: null,
  unlocks: unlocksForLevel(level.number),
}));

/**
 * `dailyGoal` — kunlik maqsad variantlari (§7).
 *
 * Variant nomlari va tavsiflari ilovada kartochka sifatida
 * chiziladi (`GoalSheet`), shuning uchun `DEFAULT_GOAL_RULES`
 * dagi yalang'och daqiqalar yetmaydi.
 */
export const DAILY_GOAL_DEFAULT = {
  options: [
    {
      minutes: 5,
      name: { uz: 'Yengil', ru: 'Лёгкий', en: 'Easy' },
      description: {
        uz: '~35 sahifa haftasiga',
        ru: '~35 страниц в неделю',
        en: '~35 pages a week',
      },
      isDefault: false,
      sortOrder: 1,
    },
    {
      minutes: 10,
      name: { uz: 'Muntazam', ru: 'Регулярный', en: 'Regular' },
      description: {
        uz: '~70 sahifa haftasiga',
        ru: '~70 страниц в неделю',
        en: '~70 pages a week',
      },
      isDefault: false,
      sortOrder: 2,
    },
    {
      minutes: 20,
      name: { uz: 'Jiddiy', ru: 'Серьёзный', en: 'Serious' },
      description: {
        uz: '~140 sahifa haftasiga',
        ru: '~140 страниц в неделю',
        en: '~140 pages a week',
      },
      isDefault: true,
      sortOrder: 3,
    },
    {
      minutes: 30,
      name: { uz: 'Ishtiyoqli', ru: 'Увлечённый', en: 'Passionate' },
      description: {
        uz: '~210 sahifa haftasiga',
        ru: '~210 страниц в неделю',
        en: '~210 pages a week',
      },
      isDefault: false,
      sortOrder: 4,
    },
  ],
  changeAppliesFrom: 'NEXT_DAY',
  removedOptionMigration: 'NEAREST',
  reminder: {
    defaultEnabled: true,
    defaultTime: '21:00',
    skipIfGoalDone: true,
    maxPerDay: 1,
  },
};
