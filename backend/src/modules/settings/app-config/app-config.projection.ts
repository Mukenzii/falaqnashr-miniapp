import { parseReferralRules } from '@modules/social/referral-settings';
import { SettingKey } from '../settings-registry';
import {
  activeOnly,
  asArray,
  byCode,
  bySortOrder,
  compact,
  isObject,
  omit,
  pick,
} from './projection-utils';
import { parseRegions, selectableRegions } from '../regions';
import { parseSurvey, selectableHeardFrom } from '../survey';
import {
  effectiveYear,
  parseYearlyChallenge,
  targetForYear,
} from '@modules/gamification/yearly-challenge';
import { REVIEW_SETTINGS_DEFAULT } from '../defaults/reviews.defaults';

/**
 * Settings kalitlarini `GET /app-config` javobiga proyeksiya qiladi
 * (ADMIN_API.md §2.1, ADMIN_PANEL.md §3.1, BACKEND_API.md §3.1).
 *
 * Ikki qoida butun fayl bo'ylab amal qiladi:
 * 1. Faqat-server maydon ommaviy javobga chiqmaydi — shuning uchun bu yerda
 *    `pick` (oq ro'yxat) `omit` dan afzal, yangi maydon tasodifan ochilmasin.
 * 2. Saqlanmagan kalit blok qoldirmaydi — ilovada zaxira konfiguratsiya yo'q,
 *    bo'sh blok uni chalg'itardi.
 */

type Settings = Partial<Record<SettingKey, any>>;

/** `Asia/Tashkent` — sana-faqat qiymatlarni ISO ga o'girishda ishlatiladi. */
const TASHKENT_OFFSET = '+05:00';

export function buildAppConfig(configVersion: number, settings: Settings): Record<string, any> {
  return compact({
    configVersion,
    featureFlags: settings.featureFlags ?? undefined,
    gamification: gamificationBlock(settings),
    goal: goalBlock(settings),
    streak: settings.streak ?? undefined,
    levels: settings.levels ? asArray(settings.levels) : undefined,
    badges: badgesBlock(settings),
    rewards: rewardsBlock(settings),
    giftBoxes: giftBoxesBlock(settings),
    avatars: avatarListBlock(settings, 'avatars'),
    frames: avatarListBlock(settings, 'frames'),
    yearlyChallenge: yearlyChallengeBlock(settings),
    wrapped: wrappedBlock(settings),
    texts: textsBlock(settings),
    mascot: settings.celebrations?.mascot ?? undefined,
    leaderboards: leaderboardsBlock(settings),
    invites: invitesBlock(settings),
    reviews: reviewsBlock(settings),
    highlightCategories: settings.quoteCategories
      ? asArray(settings.quoteCategories.categories)
      : undefined,
    search: searchBlock(settings),
    home: homeBlock(settings),
    notifications: notificationsBlock(settings),
    subscription: settings.subscription ?? undefined,
    payments: paymentsBlock(settings),
    regions: regionsBlock(settings),
    survey: surveyBlock(settings),
  });
}

/** Uch kalitdan yig'iladi: `gamification`, `antiCheat`, `earnRules`. */
function gamificationBlock(settings: Settings): Record<string, any> | undefined {
  const block = compact({
    ...(pick(settings.gamification, ['timezone', 'dayBoundaryTime', 'currency']) ?? {}),
    antiCheat: pick(settings.antiCheat, [
      'ebookPageTurnWindowSec',
      'minSecondsPerPage',
      'heartbeatIntervalSec',
    ]),
    earnRules: settings.earnRules ? activeOnly(settings.earnRules) : undefined,
  });

  return Object.keys(block).length ? block : undefined;
}

/** `dailyGoal` → yuqori darajadagi `goal` (gamification ichida emas). */
function goalBlock(settings: Settings): any {
  if (!settings.dailyGoal) return undefined;
  return omit(settings.dailyGoal, ['removedOptionMigration']);
}

/** Yashirin nishonlar (reyting sovrinlari) ilovaga ko'rinmaydi. */
function badgesBlock(settings: Settings): any[] | undefined {
  if (!settings.badges) return undefined;
  return activeOnly(settings.badges).filter((badge) => badge?.isHidden !== true);
}

/** `catalog` — faqat server; qolgan uch qism faol elementlari bilan. */
function rewardsBlock(settings: Settings): Record<string, any> | undefined {
  const rewards = settings.rewards;
  if (!isObject(rewards)) return undefined;

  return compact({
    road: (rewards as any).road ? activeOnly((rewards as any).road) : undefined,
    streak: (rewards as any).streak ? activeOnly((rewards as any).streak) : undefined,
    rules: (rewards as any).rules ? asArray((rewards as any).rules) : undefined,
  });
}

/** Quti tarkibi va triggeri — faqat server; ilovaga faqat ko'rinish maydonlari. */
function giftBoxesBlock(settings: Settings): any[] | undefined {
  if (!settings.giftBoxes) return undefined;
  return activeOnly(settings.giftBoxes)
    .map((box) => pick(box, ['code', 'title', 'eyebrow', 'iconUrl']))
    .filter((box) => box !== undefined);
}

/** `avatars` kaliti ikkita ro'yxatni saqlaydi — ikkita yuqori daraja blokiga bo'linadi. */
function avatarListBlock(settings: Settings, list: 'avatars' | 'frames'): any[] | undefined {
  const source = settings.avatars;
  if (!isObject(source) || (source as any)[list] === undefined) return undefined;
  return activeOnly((source as any)[list]);
}

function wrappedBlock(settings: Settings): Record<string, any> | undefined {
  const wrapped = settings.wrapped;
  if (!isObject(wrapped)) return undefined;

  const source = wrapped as any;
  // Ikkisi ham **faqat server** qarori: ilova `cards` ro'yxatiga
  // qarab chizadi, chegaralarni o'zi qayta hisoblamaydi.
  const block = omit(source, ['minActivityMinutes', 'maxTopPercent']);

  if (source.cards !== undefined) {
    // `[{code, isEnabled}]` → `[code]`: ilova tartibni massivdan oladi.
    // Kodi to'ldirilmagan qator (admin yarim saqlagan holat) tashlanadi —
    // `List<String>` ni o'qiydigan ilova `null` da yiqilardi.
    block.cards = activeEnabled(source.cards)
      .map((card: any) => card?.code)
      .filter((code: any) => typeof code === 'string' && code.length > 0);
  }
  if (typeof source.availableFrom === 'string') {
    block.availableFrom = toIsoStart(source.availableFrom);
  }
  if (typeof source.availableUntil === 'string') {
    block.availableUntil = toIsoEnd(source.availableUntil);
  }

  return block;
}

/** `celebrations` uch joyga bo'linadi: `texts.celebrations`, `texts.modalOrder`, `mascot`. */
function textsBlock(settings: Settings): Record<string, any> | undefined {
  const celebrations = settings.celebrations;
  if (!isObject(celebrations)) return undefined;

  const block = compact({
    celebrations: (celebrations as any).events,
    modalOrder: (celebrations as any).modalOrder,
  });

  return Object.keys(block).length ? block : undefined;
}

/**
 * Yillik marafon bloki.
 *
 * `defaultTargetBooks` **joriy yilning amaldagi maqsadi** bilan
 * almashtiriladi (`targetsByYear`). Nega: ilova karta sarlavhasini
 * shu blokdan oladi (`{target}` o'rinbosari bilan), progressni esa
 * `GET /me/challenges/yearly` dan — ikkisi ajralsa, karta
 * "2026 marafoni · 24 kitob" deb yozib, pastda "0 / 4" ni
 * ko'rsatardi.
 *
 * `targetsByYear` va `startDate` **ilovaga chiqmaydi**: biri
 * server hisobining ichki detali, ikkinchisi ham (oyna boshini
 * server hisoblaydi).
 */
function yearlyChallengeBlock(settings: Settings): Record<string, any> | undefined {
  const source = settings.yearlyChallenge;
  if (!isObject(source)) return undefined;

  // **Oq ro'yxat**, `omit` emas: sozlamada qolgan eski maydon
  // (`startsAt`/`endsAt` — admin panel hali yuborib turgan) aks
  // holda mobilga chiqib ketardi va ilova oynani shundan
  // hisoblashi mumkin edi. Server esa oynani **kalendar yildan**
  // oladi, "ortda" hisobini `startDate` (launch kuni) bilan —
  // ya'ni ikki manba ajralib ketardi.
  const block = pick(source, [
    'year',
    'title',
    'defaultTargetBooks',
    'userCanChangeTarget',
    'targetOptions',
    'countsAudio',
  ]);

  // Maqsad **parser orqali**: `targetsByYear` da chegaradan
  // tashqari qiymat (0 yoki 1000) bo'lsa, parser uni tushiradi va
  // `targetForYear` 24 ni beradi. Bu yerda xom qiymat olinsa,
  // karta "0 kitob" deb yozib, progress `/24` bo'yicha chizilardi
  // — ya'ni proyeksiya o'zi oldini olishi kerak bo'lgan ajralish.
  const rules = parseYearlyChallenge(source);
  block.defaultTargetBooks = targetForYear(rules, effectiveYear(rules));

  return block;
}

/**
 * `types[]` → `tabs[{scope, periods[]}]`: yoqilganlari, kichik harfda.
 * Qolgan maydonlar (`topListSize`, `minMinutesToAppear`, `prizeBanner` …) —
 * faqat server, `GET /leaderboards` javobini yig'ishda ishlatiladi.
 */
function leaderboardsBlock(settings: Settings): Record<string, any> | undefined {
  const source = settings.leaderboards;
  if (!isObject(source)) return undefined;

  const shared = pick(source, [
    'tieBreak',
    'nameFormat',
    'globalParticipationDefault',
    'allowUserHideName',
    'rules',
    'disclaimer',
  ]);

  const block: Record<string, any> = { ...shared };

  if ((source as any).types !== undefined) {
    const byScope = new Map<string, string[]>();
    for (const type of activeEnabled((source as any).types)) {
      if (typeof type?.scope !== 'string' || typeof type?.period !== 'string') continue;
      const scope = type.scope.toLowerCase();
      const periods = byScope.get(scope) ?? [];
      periods.push(type.period.toLowerCase());
      byScope.set(scope, periods);
    }
    block.tabs = [...byScope].map(([scope, periods]) => ({ scope, periods }));
  }

  return Object.keys(block).length ? block : undefined;
}

/**
 * `invites` — `referral` va `earnRules[INVITE]` dan yig'iladi.
 * Mukofot miqdorining yagona manbai `earnRules` (D: `referral` da takrorlanmaydi).
 */
function invitesBlock(settings: Settings): Record<string, any> | undefined {
  const referral = settings.referral;
  const rule = byCode(settings.earnRules, 'INVITE');

  const block = compact({
    ...(pick(referral, ['inviteeBonusAcorns', 'ctaLabel', 'bannerTitle', 'bannerHint']) ?? {}),
    // B11: ilova "do'stga 3 kun", "5 do'st → 90 kun" matnlarini shundan
    // chizadi. Normallashtirilgan qiymat (xom JSON emas) — server qanday
    // tushunsa, ilova ham shunday ko'rsin.
    subscriptionProgram: referral ? parseReferralRules(referral).subscriptionProgram : undefined,
    rewardAcorns: rule?.amount,
    inviteeMinMinutes: rule?.params?.inviteeMinMinutes,
    isActive: rule ? rule.isActive !== false : undefined,
  });

  return Object.keys(block).length ? block : undefined;
}

/** `reviews` — `reviewSettings`, `reviewTags` va `earnRules[REVIEW]` dan. */
function reviewsBlock(settings: Settings): Record<string, any> | undefined {
  const rule = byCode(settings.earnRules, 'REVIEW');

  const block = compact({
    ...(pick(settings.reviewSettings, ['maxChars', 'ratingLabels']) ?? {}),
    // `requireCompletion` ham chiqadi: ilova baholash tugmasini
    // o'zi yashirsin, foydalanuvchi `403` ga urilmasin.
    //
    // **Normalizatsiya majburiy.** Sozlama sxemasiz JSONB, ya'ni
    // admin `"true"` satrini ham saqlashi mumkin. Server tomoni
    // faqat haqiqiy `boolean` ni oladi (`requiresCompletion()`),
    // shuning uchun xom qiymat uzatilsa ilova va server bir xil
    // sozlamani teskari talqin qilardi: `"false"` satri ilovada
    // truthy bo'lib tugmani yashirar, serverda esa shart o'chiq
    // qolardi. Talqin bitta joyda bo'lishi uchun bu yerda ham
    // o'sha qoida qo'llanadi.
    // Kalit **saqlangan** bo'lsagina: `reviewSettings` umuman
    // yo'q bo'lsa blok ham qurilmaydi ("saqlanmagan kalit blok
    // qoldirmaydi" qoidasi).
    requireCompletion: isObject(settings.reviewSettings)
      ? boolOrDefault(
          (settings.reviewSettings as any).requireCompletion,
          REVIEW_SETTINGS_DEFAULT.requireCompletion,
        )
      : undefined,
    tags: settings.reviewTags ? bySortOrder(activeOnly(settings.reviewTags)) : undefined,
    minCharsForReward: rule?.params?.minChars,
  });

  return Object.keys(block).length ? block : undefined;
}

/** Sxemasiz sozlamadan `boolean`; boshqa tur kelsa — standart. */
function boolOrDefault(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** `synonyms`, `normalization`, `suggestions` va pinned mualliflar — faqat server. */
function searchBlock(settings: Settings): Record<string, any> | undefined {
  const source = settings.search;
  if (!isObject(source)) return undefined;

  const genresSource = (source as any).genres;
  const genres = pick(genresSource, ['categoryIds', 'limit', 'showCounts']);
  // `AUTO` rejimda turkumlarni server tanlaydi — admin ro'yxati yuborilmaydi.
  if (genres && genresSource?.mode === 'AUTO') genres.categoryIds = [];

  const block = compact({
    genres,
    popularAuthors: pick((source as any).popularAuthors, ['limit']),
  });

  return Object.keys(block).length ? block : undefined;
}

/** `homeSections` → `home`; o'chirilgan bo'limlar yuborilmaydi. */
function homeBlock(settings: Settings): Record<string, any> | undefined {
  const source = settings.homeSections;
  if (!isObject(source)) return undefined;

  const result: Record<string, any> = {};
  for (const [name, value] of Object.entries(source as Record<string, any>)) {
    result[name] = Array.isArray(value)
      ? value.filter((item) => isObject(item) && (item as any).enabled !== false)
      : value;
  }
  return result;
}

/** Shablonlar va cheklovlar — faqat server; ilovaga faqat sozlanadigan turlar. */
function notificationsBlock(settings: Settings): Record<string, any> | undefined {
  const source = settings.notificationTemplates;
  if (!isObject(source) || (source as any).types === undefined) return undefined;

  const types = bySortOrder(
    asArray((source as any).types).filter(
      (type) => isObject(type) && (type as any).userConfigurable !== false,
    ),
  );
  return { types };
}

/**
 * Viloyatlar (Qaror Q6).
 *
 * Ilova ro'yxatni shu yerdan oladi va **faqat kodni** yuboradi.
 * `isActive: false` bo'lganlar chiqmaydi: ro'yxatdan chiqarilgan
 * viloyat yangi manzilda tanlanmasligi kerak, lekin eski
 * yozuvlardagi snapshot nom joyida qoladi.
 *
 * Ro'yxat **`parseRegions` orqali** o'tadi — backend qabul
 * qiladigan ro'yxat bilan bir xil bo'lishi uchun. Aks holda admin
 * `code: "uz-sa"` saqlasa ilova shu ko'rinishda yuborib `400`
 * olardi (server kodni katta harfga keltiradi), `{}` saqlangan
 * bo'lsa esa ilova bo'sh ro'yxat ko'rardi — `parseRegions` bunday
 * hujjatda standart ro'yxatga qaytadi, ya'ni ikkisi bir xil.
 *
 * Kalit umuman saqlanmagan bo'lsa blok **chiqmaydi** — qolgan
 * bloklar bilan bir qoida.
 */
function regionsBlock(settings: Settings): any[] | undefined {
  if (settings.regions === undefined || settings.regions === null) return undefined;

  return selectableRegions(parseRegions(settings.regions))
    .map((region) => pick(region, ['code', 'name']))
    .filter((region) => region !== undefined);
}

/**
 * Ro'yxatdan keyingi so'rovnoma (B12). Ilovaga faqat faol
 * variantlar, `sortOrder` bo'yicha, `code` + `label` bilan.
 * Kalit saqlanmagan bo'lsa blok chiqmaydi (qolgan bloklar qoidasi).
 */
function surveyBlock(settings: Settings): Record<string, any> | undefined {
  if (settings.survey === undefined || settings.survey === null) return undefined;
  const survey = parseSurvey(settings.survey);
  return {
    enabled: survey.enabled,
    heardFromOptions: selectableHeardFrom(survey).map(({ code, label }) => ({ code, label })),
  };
}

function paymentsBlock(settings: Settings): Record<string, any> | undefined {
  const source = settings.paymentMethods;
  if (!isObject(source)) return undefined;

  const block = compact({
    methods: (source as any).methods
      ? bySortOrder(
          asArray((source as any).methods).filter(
            (method) => isObject(method) && (method as any).isEnabled !== false,
          ),
        )
          .map((method) => pick(method, ['code', 'name', 'iconUrl', 'supportsAutoRenew']))
          .filter((method) => method !== undefined)
      : undefined,
    defaultMethod: (source as any).defaultMethod,
  });

  return Object.keys(block).length ? block : undefined;
}

// ── Yordamchilar ───────────────────────────────────────────────────

/** `isEnabled: false` va obyekt bo'lmagan elementlarni tashlaydi. */
function activeEnabled(list: any): any[] {
  return asArray(list).filter((item) => isObject(item) && (item as any).isEnabled !== false);
}

function toIsoStart(date: string): string {
  return `${date}T00:00:00${TASHKENT_OFFSET}`;
}

function toIsoEnd(date: string): string {
  return `${date}T23:59:59${TASHKENT_OFFSET}`;
}
