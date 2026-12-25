import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';
import { LocalizedText } from '@common/localization';
import { Banner } from '@modules/catalog/banners/banner.entity';
import { BannerTarget } from '@modules/catalog/banners/banner-target.enum';
import { BannerV2Meta } from '@modules/catalog/banners/banner-v2-meta.entity';
import {
  BannerAudience,
  BannerV2Target,
  BannerVariant,
} from '@modules/catalog/banners/banner-v2.enum';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { EditionAvailability } from '@modules/catalog/books/edition-availability.enum';
import { AssetKind } from '@modules/content/asset-kind.enum';
import { AssetStatus } from '@modules/content/asset-status.enum';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import dataSource from '@config/data-source';

loadEnv();

/**
 * v2 banner turlari uchun demo bannerlar (mobil feedback §4).
 *
 * Muammo **kodda emas, ma'lumotda** edi: `PLAN`,
 * `SUBSCRIPTION_PAGE`, `REWARDS`, `LEADERBOARD`, `BOOK_LISTEN`
 * maqsadlari serverda bor, lekin stagingdagi ikki demo banner
 * ikkisi ham v1 turida (`BOOK`, `COLLECTION`) — ya'ni ilova tayyor
 * bo'lgan yangi turlarni sinab ko'rishning **iloji yo'q** edi.
 *
 * **Idempotent:** har banner qat'iy id bilan yaratiladi, qayta
 * ishga tushirilsa mavjudlari tegilmaydi (admin tahrirlagan matn
 * yoki rasm ustiga yozilmaydi).
 *
 * **Demo ma'lumot** — faqat staging/dev uchun. Prodda ishga
 * tushirilmaydi: bannerlarni kontent jamoasi admin panelidan
 * qo'yadi.
 */

/** Qat'iy id'lar — idempotentlik shu yerdan keladi. */
const IDS = {
  plan: 'b2000000-0000-4000-8000-000000000001',
  subscriptionPage: 'b2000000-0000-4000-8000-000000000002',
  rewards: 'b2000000-0000-4000-8000-000000000003',
  leaderboard: 'b2000000-0000-4000-8000-000000000004',
  bookListen: 'b2000000-0000-4000-8000-000000000005',
} as const;

const IMAGE = (slug: string) => `https://picsum.photos/seed/${slug}/1200/600`;

const t = (uz: string, cyrl: string, ru: string, en: string): LocalizedText => ({
  uz,
  'uz-Cyrl': cyrl,
  ru,
  en,
});

interface DemoBanner {
  id: string;
  sortOrder: number;
  title: LocalizedText;
  subtitle: LocalizedText | null;
  eyebrow: LocalizedText | null;
  ctaLabel: LocalizedText | null;
  imageSlug: string;
  backgroundColor: string | null;
  variant: BannerVariant;
  audience: BannerAudience;
  v2Target: BannerV2Target;
  /** v1 turi — `BOOK_LISTEN` uchun `BOOK` bo'lishi **shart**. */
  v1Target: BannerTarget;
}

/**
 * Demo bannerlar — har bir v2 maqsadi uchun bittasi.
 *
 * `BOOK_LISTEN` manzil sifatida bannerning v1 `targetBookId` sini
 * ishlatadi, shuning uchun v1 turi `BOOK` va kitob audio nashriga
 * ega bo'lishi kerak (`banner-v2-meta.service.ts`).
 */
const DEMO: readonly DemoBanner[] = [
  {
    id: IDS.plan,
    sortOrder: 10,
    title: t('Gold obuna', 'Gold обуна', 'Подписка Gold', 'Gold subscription'),
    subtitle: t(
      'Audio va e-kitoblar — cheksiz',
      'Аудио ва э-китоблар — чексиз',
      'Аудио и э-книги — без ограничений',
      'Audio and e-books — unlimited',
    ),
    eyebrow: t('TAVSIYA', 'ТАВСИЯ', 'РЕКОМЕНДУЕМ', 'RECOMMENDED'),
    ctaLabel: t('Obuna bo‘lish', 'Обуна бўлиш', 'Подписаться', 'Subscribe'),
    imageSlug: 'falaq-plan',
    backgroundColor: '#1F2A44',
    variant: BannerVariant.PLAN_PROMO,
    audience: BannerAudience.NON_SUBSCRIBER,
    v2Target: BannerV2Target.PLAN,
    v1Target: BannerTarget.URL,
  },
  {
    id: IDS.subscriptionPage,
    sortOrder: 11,
    title: t(
      'Tariflarni solishtirib ko‘ring',
      'Тарифларни солиштириб кўринг',
      'Сравните тарифы',
      'Compare the plans',
    ),
    subtitle: null,
    eyebrow: null,
    ctaLabel: t('Tariflar', 'Тарифлар', 'Тарифы', 'Plans'),
    imageSlug: 'falaq-plans',
    backgroundColor: null,
    variant: BannerVariant.PLAN_PROMO,
    audience: BannerAudience.NON_GOLD,
    v2Target: BannerV2Target.SUBSCRIPTION_PAGE,
    v1Target: BannerTarget.URL,
  },
  {
    id: IDS.rewards,
    sortOrder: 12,
    title: t(
      'Yong‘oq yig‘ing, sovrin oling',
      'Ёнғоқ йиғинг, соврин олинг',
      'Собирайте орешки и получайте призы',
      'Collect acorns, get rewards',
    ),
    subtitle: t('Mukofotlar yo‘li', 'Мукофотлар йўли', 'Путь наград', 'Rewards road'),
    eyebrow: null,
    ctaLabel: t('Mukofotlar', 'Мукофотлар', 'Награды', 'Rewards'),
    imageSlug: 'falaq-rewards',
    backgroundColor: '#2E7D32',
    variant: BannerVariant.IMAGE,
    audience: BannerAudience.ALL,
    v2Target: BannerV2Target.REWARDS,
    v1Target: BannerTarget.URL,
  },
  {
    id: IDS.leaderboard,
    sortOrder: 13,
    title: t(
      'Haftalik reyting boshlandi',
      'Ҳафталик рейтинг бошланди',
      'Начался недельный рейтинг',
      'The weekly leaderboard has started',
    ),
    subtitle: t(
      'Do‘stlaringiz orasida birinchi bo‘ling',
      'Дўстларингиз орасида биринчи бўлинг',
      'Станьте первым среди друзей',
      'Be first among your friends',
    ),
    eyebrow: null,
    ctaLabel: t('Reyting', 'Рейтинг', 'Рейтинг', 'Leaderboard'),
    imageSlug: 'falaq-leaderboard',
    backgroundColor: '#8E24AA',
    variant: BannerVariant.IMAGE,
    audience: BannerAudience.ALL,
    v2Target: BannerV2Target.LEADERBOARD,
    // Faqat `BOOK_LISTEN` kitob talab qiladi; qolganlarida v1
    // ilovasi uchun manzil `URL` bo'ladi.
    v1Target: BannerTarget.URL,
  },
  {
    id: IDS.bookListen,
    sortOrder: 14,
    title: t('Tinglab ko‘ring', 'Тинглаб кўринг', 'Послушайте', 'Give it a listen'),
    subtitle: null,
    eyebrow: t('AUDIOKITOB', 'АУДИОКИТОБ', 'АУДИОКНИГА', 'AUDIOBOOK'),
    ctaLabel: t('Tinglash', 'Тинглаш', 'Слушать', 'Listen'),
    imageSlug: 'falaq-listen',
    backgroundColor: null,
    variant: BannerVariant.BOOK_COVER,
    audience: BannerAudience.ALL,
    v2Target: BannerV2Target.BOOK_LISTEN,
    v1Target: BannerTarget.BOOK,
  },
];

async function run(): Promise<void> {
  // Bu **demo** ma'lumot: bannerlar `isActive: true` bo'lib, to'g'ridan
  // asosiy sahifa karuseliga tushadi va rasmlari picsum.photos dan.
  // Prodda bannerlarni kontent jamoasi admin panelidan qo'yadi,
  // shuning uchun tasodifiy ishga tushirish to'siladi. Ataylab
  // kerak bo'lsa — `--force`.
  if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    console.error(
      "❌ Production: demo bannerlar qo'yilmaydi (asosiy sahifaga chiqib ketardi).\n" +
        "   Ataylab kerak bo'lsa: npm run seed:banners-v2 -- --force",
    );
    process.exitCode = 1;
    return;
  }

  const ds: DataSource = dataSource;
  await ds.initialize();

  try {
    const banners = ds.getRepository(Banner);

    // Banner matni "Gold obuna" deydi, shuning uchun **Gold** tarifi
    // olinadi. Aks holda eng arzon (odatda oylik Silver) tanlanib,
    // banner boshqa narsani reklama qilardi.
    const planRepo = ds.getRepository(SubscriptionPlan);
    const plan =
      (await planRepo.findOne({
        where: { isActive: true, tier: SubscriptionTier.GOLD },
        order: { price: 'ASC' },
      })) ?? (await planRepo.findOne({ where: { isActive: true }, order: { price: 'DESC' } }));

    // `BOOK_LISTEN` ning v1 turi `BOOK`, ya'ni ko'rsatadigan kitob
    // kerak. Shart **haqiqatan tinglanadigan** bo'lishi: faqat
    // `format = AUDIO` qatori yetmaydi —
    //   * nashr faol bo'lmasa yoki tayyor CONTENT asset bo'lmasa,
    //     pleyer bo'sh ochiladi;
    //   * `audioStatus = COMING_SOON` bo'lsa, nashr ommaviy javobdan
    //     butunlay olib tashlanadi (`hideComingSoonEditions`) va
    //     ilovada "Tinglash" tugmasi **ko'rinmaydi**, ya'ni banner
    //     maqsadiga yetmaydi.
    const audioBook = await ds
      .createQueryBuilder()
      .select('book.id', 'id')
      .from('books', 'book')
      .innerJoin('book_editions', 'edition', 'edition."bookId" = book.id')
      .innerJoin(
        'encrypted_assets',
        'asset',
        'asset."editionId" = edition.id AND asset.kind = :kind AND asset.status = :ready ' +
          'AND asset.deleted_at IS NULL',
        { kind: AssetKind.CONTENT, ready: AssetStatus.READY },
      )
      // Ustun nomlari aralash: `book_id` snake, `"audioStatus"` camel.
      .leftJoin('book_v2_meta', 'meta', 'meta.book_id = book.id')
      .where('book.status = :status', { status: BookStatus.PUBLISHED })
      .andWhere('book.deleted_at IS NULL')
      .andWhere('edition.format = :format', { format: BookFormat.AUDIO })
      .andWhere('edition.deleted_at IS NULL')
      .andWhere('edition."isActive" = true')
      .andWhere('(meta.book_id IS NULL OR meta."audioStatus" <> :comingSoon)', {
        comingSoon: EditionAvailability.COMING_SOON,
      })
      .orderBy('book.created_at', 'ASC')
      .limit(1)
      .getRawOne<{ id: string }>();

    let created = 0;
    let skipped = 0;
    let blocked = 0;

    for (const demo of DEMO) {
      if (await banners.exists({ where: { id: demo.id }, withDeleted: true })) {
        skipped += 1;
        continue;
      }

      // Yaratib bo'lmaydigan bannerni **jimgina tashlab ketmaymiz**:
      // sababi va kerakli seed aytiladi, aks holda mobil jamoa
      // "banner yo'q" deb yana shu bandga qaytardi. Yakuniy hisobda
      // ham ko'rinadi (`blocked`).
      if (demo.v2Target === BannerV2Target.PLAN && !plan) {
        console.warn(`⚠️  ${demo.v2Target}: faol tarif yo'q — \`npm run seed:plans\` kerak.`);
        blocked += 1;
        continue;
      }
      if (demo.v1Target === BannerTarget.BOOK && !audioBook) {
        console.warn(
          `⚠️  ${demo.v2Target}: tinglanadigan audio kitob yo'q ` +
            '(nashr etilgan kitob + faol AUDIO nashr + tayyor CONTENT asset + ' +
            '`audioStatus` ≠ `COMING_SOON`) — `npm run seed` va `npm run seed:content` kerak.',
        );
        blocked += 1;
        continue;
      }

      await ds.transaction(async (manager) => {
        await manager.getRepository(Banner).insert({
          id: demo.id,
          title: demo.title,
          subtitle: demo.subtitle,
          imageUrl: IMAGE(demo.imageSlug),
          targetType: demo.v1Target,
          // v1 ilovasi ham bosa oladi: `URL` turida manzil kerak,
          // `BOOK` turida esa kitob.
          targetUrl: demo.v1Target === BannerTarget.URL ? 'https://falaq.uz' : null,
          targetBookId: demo.v1Target === BannerTarget.BOOK ? (audioBook?.id ?? null) : null,
          sortOrder: demo.sortOrder,
          isActive: true,
        });

        await manager.getRepository(BannerV2Meta).insert({
          bannerId: demo.id,
          variant: demo.variant,
          eyebrow: demo.eyebrow,
          ctaLabel: demo.ctaLabel,
          backgroundColor: demo.backgroundColor,
          audience: demo.audience,
          targetType: demo.v2Target,
          targetPlanId: demo.v2Target === BannerV2Target.PLAN ? (plan?.id ?? null) : null,
          autoTitle: false,
        });
      });

      created += 1;
      console.log(`✅ ${demo.v2Target} (${demo.variant}, ${demo.audience})`);
    }

    console.log(
      `\nDemo bannerlar: ${created} ta yaratildi, ${skipped} ta allaqachon bor, ` +
        `${blocked} ta yaratilmadi (jami ${DEMO.length} ta v2 maqsadi).`,
    );
  } finally {
    await ds.destroy();
  }
}

void run().catch((error) => {
  console.error('❌ seed:banners-v2 yiqildi:', error);
  process.exit(1);
});
