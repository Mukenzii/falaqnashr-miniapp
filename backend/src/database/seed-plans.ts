import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { DataSource, IsNull } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { PlanFeature } from '@modules/subscriptions/plan-feature.types';
import {
  MONTHS_TO_DAYS,
  PERIOD_DAYS_TOLERANCE,
  validatePlanV2,
} from '@modules/subscriptions/plan-v2.rules';
import dataSource from '@config/data-source';

loadEnv();

/**
 * Obuna tariflarini v2 maydonlari bilan to'ldiradi
 * (mobil feedback #1.3, BACKEND_API.md §3.30).
 *
 * Muammo: stagingda faqat **ikki** tarif bor va ikkisi ham
 * `formats: [AUDIO, EBOOK]`, `tier: NULL` — ya'ni ilovada
 * ikkisi ham Gold bo'lib ko'rinadi va Silver/Gold farqini,
 * shu bilan birga §2.2 dagi qarorni sinab bo'lmaydi.
 *
 * **Idempotent va buzmaydigan.** Ikki xil ish qiladi:
 *
 * 1. **Mavjud tarifni "qabul qiladi"** — `tier` i bo'sh tarif
 *    `periodDays` va `formats` bo'yicha matritsadagi o'rniga
 *    moslansa, faqat **bo'sh** v2 maydonlari to'ldiriladi.
 *    `price`, `name`, `periodDays`, `formats` ga **tegilmaydi**:
 *    ular tijorat qarori va admin ularni o'zi qo'ygan.
 * 2. **Yetishmaydiganini yaratadi** — matritsada bor, bazada yo'q
 *    kombinatsiya uchun yangi tarif.
 *
 * Qayta ishga tushirilsa hech narsa o'zgarmaydi.
 *
 * ⚠️ **Narxlar — taxminiy.** Ular mavjud ikki tarifdan aniq
 * formula bilan hisoblanadi (pastda) va **mahsulot egasi
 * tasdiqlashi kerak**. Maqsad — mobil jamoa Silver/Gold farqini
 * sinay olishi; prodda narxni admin panelidan qo'yadi.
 */

/**
 * Muddat jadvallari `plan-v2.rules.ts` dan **import qilinadi**,
 * nusxa ko'chirilmaydi.
 *
 * Nega muhim: ikkisi ajralib ketsa seed qoidani buzadigan qator
 * yozib qo'yardi, va natija o'ta yomon — `SubscriptionsService.update`
 * har `PATCH` da `assertPlanV2Consistent` ni birlashtirilgan
 * entity ustida ishlatadi, ya'ni bunday tarifni **boshqa hech
 * qachon tahrirlab bo'lmasdi**, hatto buzuq maydonni tuzatish
 * uchun ham.
 */
const DAYS_BY_MONTHS = MONTHS_TO_DAYS;
const DAYS_TOLERANCE = PERIOD_DAYS_TOLERANCE;

/** Qo'llanadigan muddatlar — jadvaldan hosila (qo'lda sanalmaydi). */
const PERIOD_MONTHS = Object.keys(DAYS_BY_MONTHS).map(Number);

/** Gold 1 oylik narxi topilmasa — zaxira (mavjud seed qiymati). */
const FALLBACK_MONTHLY = 30_000;

/** Tayanch narxning mantiqiy oralig'i (so'm) — tashqarisida xato. */
const MIN_BASE_PRICE = 5_000;
const MAX_BASE_PRICE = 1_000_000;

/**
 * Silver narxi Gold narxining shu ulushi.
 *
 * Silver audio qamramaydi, ya'ni arzonroq bo'lishi kerak; aniq
 * raqam tijorat qarori.
 */
const SILVER_RATIO = 0.65;

/** Uzoq muddatga chegirma: 3 oy va 12 oy uchun. */
const PERIOD_DISCOUNT: Record<number, number> = { 1: 0, 3: 0.07, 12: 0.17 };

const t = (uz: string, cyrl: string, ru: string, en: string): LocalizedText => ({
  uz,
  'uz-Cyrl': cyrl,
  ru,
  en,
});

/** Silver va Gold afzalliklari — ilovadagi kartada ko'rinadi. */
const EBOOK_FEATURES: PlanFeature[] = [
  {
    title: t(
      'Cheksiz e-kitoblar',
      'Чексиз е-китоблар',
      'Неограниченно э-книг',
      'Unlimited e-books',
    ),
    subtitle: t(
      "Obuna katalogidagi barcha kitoblarni o'qing",
      'Обуна каталогидаги барча китобларни ўқинг',
      'Читайте все книги из каталога подписки',
      'Read every book in the subscription catalogue',
    ),
  },
  {
    title: t('Oflayn kirish', 'Офлайн кириш', 'Офлайн-доступ', 'Offline access'),
    subtitle: t(
      'Yuklab oling va internetsiz foydalaning',
      'Юклаб олинг ва интернетсиз фойдаланинг',
      'Скачивайте и читайте без интернета',
      'Download and read without a connection',
    ),
  },
  {
    title: t('Reklamasiz', 'Рекламасиз', 'Без рекламы', 'No ads'),
    subtitle: null,
  },
];

const AUDIO_FEATURE: PlanFeature = {
  title: t('Audiokitoblar ham', 'Аудиокитоблар ҳам', 'И аудиокниги', 'Audiobooks too'),
  subtitle: t(
    'Istalgan audiokitobni tinglang',
    'Исталган аудиокитобни тингланг',
    'Слушайте любую аудиокнигу',
    'Listen to any audiobook',
  ),
};

interface TargetPlan {
  tier: SubscriptionTier;
  periodMonths: number;
  formats: BookFormat[];
  name: LocalizedText;
  description: LocalizedText;
  features: PlanFeature[];
  badge: LocalizedText | null;
  isRecommended: boolean;
  sortOrder: number;
}

/**
 * Matritsa: Silver/Gold × 1/3/12 oy = **olti tarif**.
 *
 * `tier` ⇔ `formats` bog'liqligi qat'iy (`validatePlanV2`):
 * SILVER audio qamramaydi, GOLD qamraydi. Shuning uchun `formats`
 * bu yerda tierdan hosila, alohida qaror emas.
 */
function targets(): TargetPlan[] {
  const list: TargetPlan[] = [];
  const tiers: { tier: SubscriptionTier; label: string; cyrl: string; ru: string; en: string }[] = [
    { tier: SubscriptionTier.SILVER, label: 'Silver', cyrl: 'Silver', ru: 'Silver', en: 'Silver' },
    { tier: SubscriptionTier.GOLD, label: 'Gold', cyrl: 'Gold', ru: 'Gold', en: 'Gold' },
  ];
  const labels: Record<number, { uz: string; cyrl: string; ru: string; en: string }> = {
    1: { uz: '1 oy', cyrl: '1 ой', ru: '1 месяц', en: '1 month' },
    3: { uz: '3 oy', cyrl: '3 ой', ru: '3 месяца', en: '3 months' },
    12: { uz: '1 yil', cyrl: '1 йил', ru: '1 год', en: '1 year' },
  };
  // Muddatlar **jadvaldan** olinadi: ro'yxat qo'lda yozilsa, yangi
  // muddat qo'shilib `PERIOD_DISCOUNT` yoki `labels` yangilanmasa,
  // `1 - undefined = NaN` bo'lib narx `NaN` chiqardi va `periodDays`
  // `NOT NULL` ni buzardi — prodda, ishlash paytida.
  const periods = PERIOD_MONTHS.map((months) => {
    const label = labels[months];
    if (!label || PERIOD_DISCOUNT[months] === undefined) {
      throw new Error(
        `Muddat jadvallari to'liq emas: ${months} oy uchun ` +
          `${!label ? 'nom' : 'chegirma'} yo'q (seed-plans.ts).`,
      );
    }
    return { months, ...label };
  });

  for (const [tierIndex, tier] of tiers.entries()) {
    for (const [periodIndex, period] of periods.entries()) {
      const isGold = tier.tier === SubscriptionTier.GOLD;
      // Eng foydali taklif — Gold yillik; ilovada ajratib ko'rsatiladi.
      const recommended = isGold && period.months === 12;
      list.push({
        tier: tier.tier,
        periodMonths: period.months,
        formats: isGold ? [BookFormat.EBOOK, BookFormat.AUDIO] : [BookFormat.EBOOK],
        name: t(
          `${tier.label} · ${period.uz}`,
          `${tier.cyrl} · ${period.cyrl}`,
          `${tier.ru} · ${period.ru}`,
          `${tier.en} · ${period.en}`,
        ),
        description: isGold
          ? t(
              'E-kitoblar va audiokitoblar — cheksiz.',
              'Е-китоблар ва аудиокитоблар — чексиз.',
              'Э-книги и аудиокниги — без ограничений.',
              'E-books and audiobooks, unlimited.',
            )
          : t(
              'Cheksiz e-kitoblar (audio kirmaydi).',
              'Чексиз е-китоблар (аудио кирмайди).',
              'Неограниченно э-книг (без аудио).',
              'Unlimited e-books (audio not included).',
            ),
        features: isGold ? [...EBOOK_FEATURES, AUDIO_FEATURE] : EBOOK_FEATURES,
        badge: recommended ? t('Eng foydali', 'Энг фойдали', 'Выгоднее всего', 'Best value') : null,
        isRecommended: recommended,
        sortOrder: 10 + tierIndex * 10 + periodIndex,
      });
    }
  }
  return list;
}

/**
 * Taxminiy narx — mavjud Gold oylik narxidan.
 *
 * Formula ataylab ko'rinib turadi: admin qaysi raqamni
 * o'zgartirishi kerakligini bilishi uchun.
 *
 * `oldPrice` **qo'yilmaydi**. U "ilgari shu narxda edi" degan
 * da'vo: entity undan `discountPercent` ni hisoblaydi va ilova
 * ustiga chizilgan narx bilan "−17%" nishonini chizadi. Hech
 * qachon amalda bo'lmagan narxni shunday ko'rsatish
 * foydalanuvchini chalg'itardi — chegirmani admin o'zi qo'yadi.
 */
function priceFor(target: TargetPlan, goldMonthly: number): number {
  const base = target.tier === SubscriptionTier.GOLD ? goldMonthly : goldMonthly * SILVER_RATIO;
  const undiscounted = base * target.periodMonths;
  return round1000(undiscounted * (1 - PERIOD_DISCOUNT[target.periodMonths]));
}

/** Ming so'mga yaxlitlash — narxlar chiroyli ko'rinsin. */
function round1000(value: number): number {
  return Math.max(1000, Math.round(value / 1000) * 1000);
}

/**
 * Taxminiy narxlar uchun tayanch: **faol** Gold oylik tarif narxi.
 *
 * Uch shart ataylab:
 *
 * — Faqat `isActive` tariflar: o'chirilgan QA yoki aksiya tarifi
 *   (masalan 1 000 so'm) tayanch bo'lib qolsa, undan hisoblangan
 *   **yillik** narx ham shunga yarasha arzon chiqardi.
 * — Tartib aniq (`sortOrder`, keyin narx): `find` qaysi qatorni
 *   topishi Postgres qaytarish tartibiga bog'liq bo'lmasin.
 * — Mantiqiy oraliq: undan tashqarida bo'lsa **xato tashlanadi**,
 *   jimgina taxmin qilinmaydi. Narx — pul masalasi, uni
 *   "ehtimol shunday" bilan qo'yib bo'lmaydi.
 *
 * Tayanch umuman topilmasa `FALLBACK_MONTHLY` ishlatiladi: bu
 * faqat bo'sh bazada bo'ladi (yangi muhit yoki test).
 */
function basePrice(existing: readonly ExistingPlan[]): number {
  const candidates = existing
    .filter(
      (plan) =>
        plan.isActive &&
        formatsMatchTier(plan.formats, SubscriptionTier.GOLD) &&
        monthsForDays(plan.periodDays) === 1,
    )
    .sort((a, b) => a.sortOrder - b.sortOrder || a.price - b.price);

  if (!candidates.length) {
    return FALLBACK_MONTHLY;
  }
  const price = candidates[0].price;
  if (price < MIN_BASE_PRICE || price > MAX_BASE_PRICE) {
    throw new Error(
      `Tayanch narx mantiqiy oraliqdan tashqarida: ${price} so'm ` +
        `(ruxsat ${MIN_BASE_PRICE}–${MAX_BASE_PRICE}). Narxni admin panelidan ` +
        "to'g'rilang yoki tariflarni qo'lda yarating — seed taxmin qilmaydi.",
    );
  }
  return price;
}

/** `periodDays` ga mos oy soni; mos kelmasa `null`. */
function monthsForDays(days: number): number | null {
  for (const [months, expected] of Object.entries(DAYS_BY_MONTHS)) {
    if (Math.abs(days - expected) <= DAYS_TOLERANCE) {
      return Number(months);
    }
  }
  return null;
}

/** Daraja uchun kutilgan formatlar to'plami. */
const FORMATS_BY_TIER: Record<SubscriptionTier, BookFormat[]> = {
  [SubscriptionTier.SILVER]: [BookFormat.EBOOK],
  [SubscriptionTier.GOLD]: [BookFormat.EBOOK, BookFormat.AUDIO],
};

/**
 * Tarifning formatlari darajaga **aynan** mos keladimi.
 *
 * Nega "audio bor/yo'q" yetarli emas: `["AUDIO"]` — hujjatlashgan
 * mahsulot shakli (faqat audio obuna). Faqat audio bitini
 * ko'rganda u GOLD deb qabul qilinar va kartasiga "Cheksiz
 * e-kitoblar", "yuklab oling va o'qing" yozilardi — kirish
 * huquqini esa `formats` hal qiladi, ya'ni e-kitob ochilmasdi.
 * To'lov qilgan odamga yolg'on va'da. Mos kelmasa — tegilmaydi.
 */
function formatsMatchTier(formats: BookFormat[] | null, tier: SubscriptionTier): boolean {
  const actual = new Set(formats ?? []);
  const expected = FORMATS_BY_TIER[tier];
  return actual.size === expected.length && expected.every((format) => actual.has(format));
}

/** Formatlar bo'yicha o'qiladigan nom (ogohlantirish matni uchun). */
function describeFormats(formats: BookFormat[] | null): string {
  return formats?.length ? JSON.stringify(formats) : "bo'sh";
}

/** Mavjud tarifning qaroriga kerakli qismi (test uchun ham shu shakl). */
export interface ExistingPlan {
  tier: SubscriptionTier | null;
  periodMonths: number | null;
  periodDays: number;
  price: number;
  formats: BookFormat[] | null;
  badge: LocalizedText | null;
  features: PlanFeature[] | null;
  isRecommended: boolean;
  isActive: boolean;
  sortOrder: number;
}

/** Yangi tarif uchun to'liq maydonlar to'plami. */
export type NewPlanFields = TargetPlan & {
  price: number;
  oldPrice: number | null;
  periodDays: number;
  isActive: boolean;
};

/** Mavjud tarifga yoziladigan **faqat bo'sh** maydonlar. */
export interface PlanPatch {
  plan: ExistingPlan;
  tier: SubscriptionTier;
  periodMonths: number;
  // Quyidagilar **faqat `--activate`** bilan — izohni qabul
  // qilish joyida ko'ring.
  sortOrder?: number;
  badge?: LocalizedText | null;
  features?: PlanFeature[];
  isRecommended?: boolean;
}

export interface PlanActions {
  adopt: PlanPatch[];
  create: NewPlanFields[];
  skip: string[];
  /** Matritsaga tushmagan tariflar — jimgina qolib ketmasin. */
  warnings: string[];
  goldMonthly: number;
}

/**
 * Qaror **toza funksiyada**, bazaga yozishdan ajratilgan.
 *
 * Nega: seed bazaga yozadi, ya'ni uning mantiqini jonli baza
 * ustida sinash xavfli va qayta takrorlanmaydi. Toza funksiya esa
 * testda "stagingdagi holat" kabi vaziyatni to'g'ridan-to'g'ri
 * beradi.
 */
/**
 * `--activate` da to'ldiriladigan **bo'sh** prezentatsiya
 * maydonlari; to'ldiradigan narsa bo'lmasa `null`.
 *
 * Admin tahriri saqlanadi: faqat bo'sh yoki standart qiymat
 * almashtiriladi.
 */
function presentationPatch(
  plan: ExistingPlan,
  target: TargetPlan,
  activate: boolean,
): Partial<PlanPatch> | null {
  if (!activate) {
    return null;
  }
  const patch: Partial<PlanPatch> = {
    ...(plan.badge === null ? { badge: target.badge } : {}),
    ...(plan.features?.length ? {} : { features: target.features }),
    ...(plan.isRecommended === target.isRecommended ? {} : { isRecommended: target.isRecommended }),
    ...(plan.sortOrder !== target.sortOrder ? { sortOrder: target.sortOrder } : {}),
  };
  return Object.keys(patch).length ? patch : null;
}

export function decidePlanActions(
  existing: readonly ExistingPlan[],
  options: { activate?: boolean } = {},
): PlanActions {
  const goldMonthly = basePrice(existing);

  const adopt: PlanPatch[] = [];
  const create: NewPlanFields[] = [];
  const skip: string[] = [];
  const warnings: string[] = [];
  const taken = new Set<ExistingPlan>();

  for (const target of targets()) {
    // O'rinni **faqat faol** tarif egallaydi: arxivlangan
    // (`isActive: false`) tarif "band" deb hisoblansa, seed
    // "to'ldirildi" deb xabar berar, ilovada esa bo'shliq
    // qolaverardi — `GET /subscriptions/plans` faqat faollarni
    // qaytaradi.
    const filled = existing.find(
      (plan) =>
        plan.isActive && plan.tier === target.tier && plan.periodMonths === target.periodMonths,
    );
    if (filled) {
      // `--activate` da to'ldirilgan tarifning **bo'sh**
      // prezentatsiya maydonlari ham to'ldiriladi: aks holda
      // oldingi yurishda qabul qilingan tarif afzalliksiz, bo'sh
      // kartada qolib ketar va keyingi yurish uni "band" deb
      // o'tkazib yuborardi.
      const patch = presentationPatch(filled, target, options.activate === true);
      if (patch) {
        taken.add(filled);
        adopt.push({
          plan: filled,
          tier: target.tier,
          periodMonths: target.periodMonths,
          ...patch,
        });
      } else {
        skip.push(`${target.tier} ${target.periodMonths} oy`);
      }
      continue;
    }

    // Nomzod ham **faqat faol**: arxivlangan aksiya tarifi qabul
    // qilinib qolsa, haqiqiy sotilayotgan tarif `tier: NULL` bilan
    // qolar va o'rin "band" bo'lgani uchun qayta ishga tushirish
    // ham tuzatmasdi.
    const candidate = existing.find(
      (plan) =>
        plan.isActive &&
        plan.tier === null &&
        !taken.has(plan) &&
        formatsMatchTier(plan.formats, target.tier) &&
        monthsForDays(plan.periodDays) === target.periodMonths,
    );

    if (candidate) {
      taken.add(candidate);
      // **Faqat `tier` va `periodMonths`.** Ular haqiqatan hosila
      // (`formats` va `periodDays` dan) va to'ldirilmaguncha ilova
      // hech narsa ko'rsatmaydi — ya'ni seed uchun xavfsiz.
      //
      // `features`, `badge`, `isRecommended` esa **yozilmaydi**:
      // ular marketing qarori. `features` ustunining standart
      // qiymati `[]`, demak "bo'sh bo'lsa to'ldiraman" qoidasi
      // amalda **har bir** mavjud tarifga tegardi — 12 ming odam
      // pul to'layotgan tarifga seed skripti va'da yozib
      // qo'yardi. `isRecommended` esa ikkinchi "tavsiya" kartasini
      // paydo qilishi mumkin edi.
      //
      // `sortOrder` faqat `--activate` bilan to'g'rilanadi: u
      // marketing emas, ro'yxatdagi o'rin, va aralashgan tartib
      // mobil jamoaga kerak bo'lgan taqqoslash ekranini aynan
      // buzadi. Sinov muhitida buni to'g'rilash o'rinli, prodda
      // esa admin o'zi tartiblaydi.
      //
      // `--activate` esa "bu sinov muhiti, katalog ishlatishga
      // yaroqli bo'lsin" degani: o'shanda `sortOrder` to'g'rilanadi
      // va **bo'sh** prezentatsiya maydonlari ham to'ldiriladi
      // (aks holda ikkita asosiy Gold kartasi afzalliklarsiz,
      // bo'sh bo'lib ko'rinardi). Prodda bu flag berilmaydi, ya'ni
      // marketing xatari nolda qoladi.
      adopt.push({
        plan: candidate,
        tier: target.tier,
        periodMonths: target.periodMonths,
        ...(presentationPatch(candidate, target, options.activate === true) ?? {}),
      });
      continue;
    }

    create.push({
      ...target,
      price: priceFor(target, goldMonthly),
      // Ataylab `null` — izohni `priceFor` da qarang.
      oldPrice: null,
      periodDays: DAYS_BY_MONTHS[target.periodMonths],
      // **Standart — o'chirilgan.** Narx taxminiy, tarif esa
      // yaratilishi bilan sotiladigan bo'lib qolardi.
      isActive: options.activate === true,
    });
  }

  // Darajaga mos kelmaydigan, lekin **faol** va `tier` i bo'sh
  // tariflar — ular jimgina qolib ketmasin. Arxivlangani
  // ogohlantirishga arzimaydi: uni hech kim ko'rmaydi.
  for (const plan of existing) {
    if (plan.isActive && plan.tier === null && !taken.has(plan)) {
      warnings.push(
        `"${plan.periodDays} kun, formats=${describeFormats(plan.formats)}" tarifi ` +
          `matritsaga tushmadi — tier bo'sh qoldi (admin o'zi qo'yadi)`,
      );
    }
  }

  return { adopt, create, skip, warnings, goldMonthly };
}

/**
 * Yoziladigan har bir qator `validatePlanV2` dan o'tadimi.
 *
 * Seed xom repozitoriy orqali yozadi, ya'ni servisdagi
 * tekshiruvlarni (`assertPlanV2Consistent`, `assertTierPeriodFree`)
 * chetlab o'tadi — shuning uchun o'zi tekshiradi.
 */
function assertInvariants(adopt: readonly PlanPatch[], create: readonly NewPlanFields[]): void {
  const problems: string[] = [];

  for (const patch of adopt) {
    const errors = validatePlanV2(
      { tier: patch.tier, periodMonths: patch.periodMonths },
      { formats: patch.plan.formats, periodDays: patch.plan.periodDays },
    );
    if (errors.length) {
      problems.push(
        `qabul qilinayotgan tarif (${patch.plan.periodDays} kun): ${errors.join('; ')}`,
      );
    }
  }
  for (const fields of create) {
    const errors = validatePlanV2(
      { tier: fields.tier, periodMonths: fields.periodMonths },
      { formats: fields.formats, periodDays: fields.periodDays },
    );
    if (errors.length) {
      problems.push(`yangi tarif "${fields.name.uz}": ${errors.join('; ')}`);
    }
    if (!Number.isFinite(fields.price) || fields.price <= 0) {
      problems.push(`yangi tarif "${fields.name.uz}": narx yaroqsiz (${fields.price})`);
    }
  }

  if (problems.length) {
    throw new Error(`Tekshiruvdan o'tmadi, hech narsa yozilmadi:\n  - ${problems.join('\n  - ')}`);
  }
}

async function run(ds: DataSource, options: { activate: boolean; dryRun: boolean }): Promise<void> {
  const repo = ds.getRepository(SubscriptionPlan);
  // Tartib **aniq**: qaror `find` natijasidagi birinchi mos
  // qatorga tayanadi, tartibsiz `find` esa Postgres qaytarish
  // tartibiga bog'liq bo'lib qolardi — bir xil bazada turli
  // natija.
  const rows = await repo.find({
    where: { deletedAt: IsNull() },
    order: { isActive: 'DESC', sortOrder: 'ASC', createdAt: 'ASC' },
  });
  const { adopt, create, skip, warnings, goldMonthly } = decidePlanActions(rows, {
    activate: options.activate,
  });

  console.log(`Mavjud tariflar: ${rows.length} ta | tayanch (Gold 1 oy): ${goldMonthly} so'm`);

  // **Yozishdan oldin invariant tekshiriladi.** Qoidani buzadigan
  // qator yozilsa, `SubscriptionsService.update` har `PATCH` da
  // `assertPlanV2Consistent` ni birlashtirilgan entity ustida
  // ishlatadi — ya'ni bunday tarifni **boshqa hech qachon
  // tahrirlab bo'lmasdi**, hatto buzuq maydonni tuzatish uchun
  // ham. Shuning uchun xato bo'lsa butun yurish bekor qilinadi.
  assertInvariants(adopt, create);

  // **Bitta tranzaksiya**: yarmi yozilib, yarmi yozilmagan
  // matritsa qolib ketmasin.
  //
  // `--dry-run` da umuman yozilmaydi: skriptning o'z asosi
  // "narxlarni tasdiqlash kerak", ya'ni nima bo'lishini **oldin**
  // ko'rish imkoni bo'lishi shart.
  if (!options.dryRun) {
    await ds.transaction(async (em) => {
      const adopted = adopt.map((patch) => {
        const plan = patch.plan as SubscriptionPlan;
        plan.tier = patch.tier;
        plan.periodMonths = patch.periodMonths;
        if (patch.sortOrder !== undefined) plan.sortOrder = patch.sortOrder;
        if (patch.badge !== undefined) plan.badge = patch.badge;
        if (patch.features !== undefined) plan.features = patch.features;
        if (patch.isRecommended !== undefined) plan.isRecommended = patch.isRecommended;
        return plan;
      });
      if (adopted.length) {
        await em.save(SubscriptionPlan, adopted);
      }
      if (create.length) {
        await em.save(
          SubscriptionPlan,
          create.map((fields) => em.create(SubscriptionPlan, fields)),
        );
      }
    });
  }

  const mark = options.dryRun ? '[sinov] ' : '';
  for (const patch of adopt) {
    const plan = patch.plan;
    console.log(
      `  ${mark}qabul qilinadi: tier=${patch.tier}, oy=${patch.periodMonths} ` +
        `(narx tegilmadi: ${plan.price} so'm)`,
    );
  }
  for (const fields of create) {
    console.log(
      `  ${mark}yaratiladi: "${fields.name.uz}" → ${fields.price} so'm | ${fields.periodDays} kun ` +
        `| ${JSON.stringify(fields.formats)} | ${fields.isActive ? 'FAOL' : "o'chirilgan"}`,
    );
  }
  for (const name of skip) {
    console.log(`  o'tkazildi (allaqachon to'ldirilgan): ${name}`);
  }
  for (const warning of warnings) {
    console.log(`  ⚠️  ${warning}`);
  }

  // **Faol** tariflar sanaladi: ilova faqat ularni ko'radi, ya'ni
  // "6 ta tarif" degan xulosa arxivlanganlarni qo'shib hisoblasa
  // yolg'on bo'lardi.
  const activeTotal = options.dryRun
    ? 0
    : await repo.count({ where: { deletedAt: IsNull(), isActive: true } });
  console.log(
    `\n${options.dryRun ? 'Sinov yurishi (hech narsa yozilmadi)' : 'Tayyor'}: ` +
      (options.dryRun ? '' : `${activeTotal} ta faol tarif | `) +
      `qabul qilindi ${adopt.length}, yaratildi ${create.length}, ` +
      `o'tkazildi ${skip.length}`,
  );
  if (!options.dryRun && activeTotal < 6) {
    console.log(
      `\n⚠️  Faol tariflar ${activeTotal} ta — ilovada to'liq matritsa (6) yo'q.\n` +
        '   Yangi tariflar narx tasdiqlangach adminkadan yoqilishi kerak.',
    );
  }
  if (create.length) {
    console.log(
      '\n⚠️  Yangi tariflarning narxlari TAXMINIY (mavjud Gold oylik narxidan).\n' +
        '   Mahsulot egasi tasdiqlab, admin panelidan narxni qo\u2018yishi kerak.',
    );
    if (!options.activate) {
      console.log(
        "   Ular **o'chirilgan** holda yaratildi — `GET /subscriptions/plans` ularni\n" +
          '   qaytarmaydi. Narx qo\u2018yilgach adminkadan yoqiladi.\n' +
          '   Sinov muhitida darhol yoqish uchun: `npm run seed:plans -- --activate`',
      );
    } else {
      console.log('   ⚠️  `--activate` berilgani uchun ular DARHOL SOTILADI.');
    }
  }
}

async function main(): Promise<void> {
  // `--activate` — ochiq rozilik: narx taxminiy bo'lgani uchun
  // standart holda tarif o'chirilgan yaratiladi.
  const activate = process.argv.includes('--activate');
  // `--dry-run` — nima bo'lishini yozmasdan ko'rish.
  const dryRun = process.argv.includes('--dry-run');
  if (dryRun && activate) {
    console.log("⚠️  `--dry-run` bilan `--activate` ma'nosiz — hech narsa yozilmaydi.");
  }
  const ds = await dataSource.initialize();
  try {
    await run(ds, { activate, dryRun });
  } finally {
    await ds.destroy();
  }
}

// Faqat skript to'g'ridan-to'g'ri ishga tushirilganda (`npm run
// seed:plans`). Guard **majburiy**: `decidePlanActions` ni unit test
// import qiladi, import esa modulni bajaradi — ya'ni test yurishida
// baza ulanishi ochilib, ulanmagan joyda `process.exit(1)` chaqirilardi
// va butun suite tasodifan yiqilardi ("Cannot log after tests are
// done" bilan birga). Nosozlik faqat vaqtga bog'liq bo'lgani uchun
// har yurishda takrorlanmasdi.
if (require.main === module) {
  main().catch((error) => {
    console.error('Tariflar seed xatosi:', error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
