import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { generateKeyPairSync } from 'crypto';
import { DataSource } from 'typeorm';

import { Author } from '@modules/catalog/authors/author.entity';
import { Category } from '@modules/catalog/categories/category.entity';
import { Collection } from '@modules/catalog/collections/collection.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { BookAccessType } from '@modules/catalog/books/book-access-type.enum';
import { Banner } from '@modules/catalog/banners/banner.entity';
import { BannerTarget } from '@modules/catalog/banners/banner-target.enum';
import { User } from '@modules/users/entities/user.entity';
import { Role, AuthProvider } from '@common/enums';
import { Device } from '@modules/devices/device.entity';
import { DevicePlatform } from '@modules/devices/device-platform.enum';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { Purchase } from '@modules/purchase/purchase.entity';
import { PurchaseStatus } from '@modules/purchase/purchase-status.enum';
import { ReviewStatus } from '@modules/reviews/review-status.enum';
import { License } from '@modules/licensing/license.entity';
import { SavedBook } from '@modules/library/saved-book.entity';
import { ReadingProgress } from '@modules/library/reading-progress.entity';
import { Bookmark } from '@modules/library/bookmark.entity';
import { Review } from '@modules/reviews/review.entity';
import { Notification } from '@modules/notifications/notification.entity';
import { NotificationType } from '@modules/notifications/notification-type.enum';

loadEnv();

const DAY = 24 * 60 * 60 * 1000;
const DEMO_PHONE = '+998900000000';
const COVER = (slug: string) => `https://picsum.photos/seed/${slug}/300/450`;

/** Seed uchun DataSource (synchronize: true — dev qulayligi, jadvallarni yaratadi). */
const ds = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  entities: ['src/**/*.entity.ts'],
  synchronize: true,
});

/** uz + uz-Cyrl ko'p tilli matn. */
const t = (uz: string, cyrl: string) => ({ uz, 'uz-Cyrl': cyrl });

async function main() {
  await ds.initialize();

  const users = ds.getRepository(User);
  if (await users.findOne({ where: { phone: DEMO_PHONE } })) {
    console.log("ℹ️  Demo ma'lumot allaqachon mavjud — seed o'tkazildi.");
    await ds.destroy();
    return;
  }

  // ── Mualliflar ──────────────────────────────────────────────────
  const authorRepo = ds.getRepository(Author);
  const [qodiriy, cholpon, hoshimov] = await authorRepo.save([
    authorRepo.create({
      name: t('Abdulla Qodiriy', 'Абдулла Қодирий'),
      bio: t("O'zbek romanchiligi asoschisi.", 'Ўзбек романчилиги асосчиси.'),
      photoUrl: COVER('qodiriy'),
      isActive: true,
    }),
    authorRepo.create({
      name: t("Cho'lpon", 'Чўлпон'),
      bio: t('Shoir va dramaturg.', 'Шоир ва драматург.'),
      photoUrl: COVER('cholpon'),
      isActive: true,
    }),
    authorRepo.create({
      name: t("O'tkir Hoshimov", 'Ўткир Ҳошимов'),
      bio: t('Mashhur nosir.', 'Машҳур носир.'),
      photoUrl: COVER('hoshimov'),
      isActive: true,
    }),
  ]);

  // ── Kategoriyalar ───────────────────────────────────────────────
  const catRepo = ds.getRepository(Category);
  const [badiiy, tarixiy, ilmiy, bolalar] = await catRepo.save([
    catRepo.create({ name: t('Badiiy', 'Бадиий'), sortOrder: 1, isActive: true }),
    catRepo.create({ name: t('Tarixiy', 'Тарихий'), sortOrder: 2, isActive: true }),
    catRepo.create({ name: t('Ilmiy', 'Илмий'), sortOrder: 3, isActive: true }),
    catRepo.create({ name: t('Bolalar', 'Болалар'), sortOrder: 4, isActive: true }),
  ]);

  // ── Kolleksiyalar ───────────────────────────────────────────────
  const colRepo = ds.getRepository(Collection);
  const [tavsiya, yangi] = await colRepo.save([
    colRepo.create({
      name: t('Tavsiya etamiz', 'Тавсия этамиз'),
      description: t('Tahririyat tanlovi.', 'Таҳририят танлови.'),
      coverUrl: COVER('rec'),
      sortOrder: 1,
      isExclusive: true,
      isActive: true,
    }),
    colRepo.create({
      name: t('Yangi kitoblar', 'Янги китоблар'),
      coverUrl: COVER('new'),
      sortOrder: 2,
      isExclusive: false,
      isActive: true,
    }),
  ]);

  // ── Kitoblar (audio + e-kitob editionlar bilan) ────────────────
  const bookRepo = ds.getRepository(Book);
  const ed = (format: BookFormat, extra: Partial<BookEdition> = {}): Partial<BookEdition> => ({
    format,
    isActive: true,
    ...extra,
  });

  const audio = (sec: number, narrator: string) =>
    ed(BookFormat.AUDIO, { durationSeconds: sec, narrator });
  const ebook = (pages: number) => ed(BookFormat.EBOOK, { pageCount: pages });

  const books = await bookRepo.save([
    bookRepo.create({
      title: t("O'tkan kunlar", 'Ўткан кунлар'),
      description: t('Tarixiy roman.', 'Тарихий роман.'),
      coverUrl: COVER('otkan'),
      accessType: BookAccessType.PURCHASE,
      price: 25000,
      publishedYear: 1925,
      sortOrder: 1,
      status: BookStatus.PUBLISHED,
      avgRating: '4.80',
      reviewCount: 2,
      // Ko'p muallifni namoyish qilish uchun ikkita muallif.
      authors: [qodiriy, cholpon],
      categories: [badiiy, tarixiy],
      collections: [tavsiya],
      editions: [audio(64800, "Akmal Po'latov"), ebook(368)] as BookEdition[],
    }),
    bookRepo.create({
      title: t('Mehrobdan chayon', 'Меҳробдан чаён'),
      coverUrl: COVER('mehrob'),
      accessType: BookAccessType.SUBSCRIPTION,
      publishedYear: 1929,
      sortOrder: 2,
      status: BookStatus.PUBLISHED,
      avgRating: '4.50',
      reviewCount: 0,
      authors: [qodiriy],
      categories: [badiiy],
      collections: [tavsiya],
      editions: [audio(54000, 'Dilnoza Karimova'), ebook(280)] as BookEdition[],
    }),
    bookRepo.create({
      title: t('Kecha va kunduz', 'Кеча ва кундуз'),
      coverUrl: COVER('kecha'),
      accessType: BookAccessType.PURCHASE,
      price: 22000,
      publishedYear: 1936,
      sortOrder: 3,
      status: BookStatus.PUBLISHED,
      avgRating: '4.20',
      reviewCount: 0,
      authors: [cholpon],
      categories: [badiiy],
      collections: [yangi],
      editions: [ebook(240)] as BookEdition[],
    }),
    bookRepo.create({
      title: t('Dunyoning ishlari', 'Дунёнинг ишлари'),
      coverUrl: COVER('dunyo'),
      accessType: BookAccessType.SUBSCRIPTION,
      publishedYear: 1982,
      sortOrder: 4,
      status: BookStatus.PUBLISHED,
      avgRating: '4.90',
      reviewCount: 0,
      authors: [hoshimov],
      categories: [badiiy],
      collections: [tavsiya, yangi],
      editions: [audio(28800, "O'tkir Hoshimov"), ebook(160)] as BookEdition[],
    }),
    bookRepo.create({
      title: t('Shum bola', 'Шум бола'),
      coverUrl: COVER('shum'),
      accessType: BookAccessType.FREE,
      publishedYear: 1936,
      sortOrder: 5,
      status: BookStatus.PUBLISHED,
      avgRating: '4.70',
      reviewCount: 0,
      authors: [hoshimov],
      categories: [bolalar, badiiy],
      collections: [yangi],
      editions: [audio(18000, 'Bola ovozi'), ebook(120)] as BookEdition[],
    }),
    bookRepo.create({
      title: t('Astronomiya asoslari', 'Астрономия асослари'),
      coverUrl: COVER('astro'),
      accessType: BookAccessType.FREE,
      publishedYear: 2020,
      sortOrder: 6,
      status: BookStatus.PUBLISHED,
      avgRating: '4.00',
      reviewCount: 0,
      authors: [],
      categories: [ilmiy],
      collections: [yangi],
      editions: [ebook(210)] as BookEdition[],
    }),
  ]);
  const [otkan, mehrob, , dunyo] = books;

  // ── Bannerlar ───────────────────────────────────────────────────
  const bannerRepo = ds.getRepository(Banner);
  await bannerRepo.save([
    bannerRepo.create({
      title: t('Binafsha shulasi', 'Бинафша шуъласи'),
      subtitle: t('Exclusive, read or listen', 'Эксклюзив, ўқинг ёки тингланг'),
      imageUrl: COVER('banner1'),
      targetType: BannerTarget.BOOK,
      targetBookId: otkan.id,
      sortOrder: 1,
      isActive: true,
    }),
    bannerRepo.create({
      title: t('Tavsiya etamiz', 'Тавсия этамиз'),
      imageUrl: COVER('banner2'),
      targetType: BannerTarget.COLLECTION,
      targetCollectionId: tavsiya.id,
      sortOrder: 2,
      isActive: true,
    }),
  ]);

  // ── Obuna tariflari ─────────────────────────────────────────────
  const planRepo = ds.getRepository(SubscriptionPlan);
  const [oylik] = await planRepo.save([
    planRepo.create({
      name: t('1 oylik', '1 ойлик'),
      description: t('Barcha obuna kitoblari.', 'Барча обуна китоблари.'),
      price: 30000,
      periodDays: 30,
      isActive: true,
      sortOrder: 1,
    }),
    planRepo.create({
      name: t('1 yillik', '1 йиллик'),
      description: t('Yiliga arzonroq.', 'Йилига арзонроқ.'),
      price: 300000,
      periodDays: 365,
      isActive: true,
      sortOrder: 2,
    }),
  ]);

  // ── Demo foydalanuvchi + qurilma (RSA kalit) ───────────────────
  const demo = await users.save(
    users.create({
      phone: DEMO_PHONE,
      fullName: 'Demo Foydalanuvchi',
      phoneVerifiedAt: new Date(),
      role: Role.USER,
      authProvider: AuthProvider.PHONE,
      isActive: true,
    }),
  );

  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const deviceId = 'demo-device-001';
  await ds.getRepository(Device).save(
    ds.getRepository(Device).create({
      userId: demo.id,
      deviceId,
      publicKey,
      platform: DevicePlatform.ANDROID,
      lastSeenAt: new Date(),
    }),
  );

  // ── Demo: xarid (PAID), obuna (ACTIVE), litsenziya, progress, sharh ─
  const now = new Date();
  await ds.getRepository(Purchase).save(
    ds.getRepository(Purchase).create({
      userId: demo.id,
      bookId: otkan.id,
      amount: otkan.price!,
      status: PurchaseStatus.PAID,
      txnId: 'mock_seed_purchase',
      paidAt: now,
    }),
  );
  await ds.getRepository(UserSubscription).save(
    ds.getRepository(UserSubscription).create({
      userId: demo.id,
      planId: oylik.id,
      status: SubscriptionStatus.ACTIVE,
      startsAt: now,
      expiresAt: new Date(now.getTime() + 30 * DAY),
      autoRenew: true,
      txnId: 'mock_seed_sub',
    }),
  );
  await ds.getRepository(License).save(
    ds.getRepository(License).create({
      userId: demo.id,
      bookId: otkan.id,
      deviceId,
      expiresAt: new Date(now.getTime() + 30 * DAY),
      lastIssuedAt: now,
    }),
  );
  await ds
    .getRepository(SavedBook)
    .save([
      ds.getRepository(SavedBook).create({ userId: demo.id, bookId: mehrob.id }),
      ds.getRepository(SavedBook).create({ userId: demo.id, bookId: dunyo.id }),
    ]);
  await ds.getRepository(ReadingProgress).save([
    // tugatilgan (sharh qoldirishga ruxsat beradi)
    ds.getRepository(ReadingProgress).create({
      userId: demo.id,
      bookId: otkan.id,
      format: BookFormat.EBOOK,
      position: 368,
      percent: 100,
    }),
    // jarayonda (Now reading + davom ettirish vidjeti)
    ds.getRepository(ReadingProgress).create({
      userId: demo.id,
      bookId: dunyo.id,
      format: BookFormat.AUDIO,
      position: 9600,
      percent: 33,
    }),
  ]);
  await ds.getRepository(Bookmark).save(
    ds.getRepository(Bookmark).create({
      userId: demo.id,
      bookId: otkan.id,
      format: BookFormat.AUDIO,
      position: 3600,
      note: 'Qiziq joy',
    }),
  );
  await ds.getRepository(Review).save([
    ds.getRepository(Review).create({
      userId: demo.id,
      bookId: otkan.id,
      rating: 5,
      text: 'Ajoyib asar!',
      // `APPROVED` ataylab: standart `PENDING` bo'lib, `PRE`
      // moderatsiyasida (2026-11-05 qarori) sharh faqat
      // muallifga ko'rinardi — kartada esa qo'lda yozilgan
      // `avgRating: 4.80` turardi, ya'ni demo ma'lumot o'zi
      // bilan ziddiyatda bo'lardi.
      status: ReviewStatus.APPROVED,
    }),
  ]);
  await ds.getRepository(Notification).save([
    ds.getRepository(Notification).create({
      userId: demo.id,
      type: NotificationType.NEW_BOOK,
      title: 'Yangi kitob',
      body: '"Shum bola" qo\'shildi',
      isRead: false,
      refId: books[4].id,
    }),
    ds.getRepository(Notification).create({
      userId: demo.id,
      type: NotificationType.PROMO,
      title: 'Aksiya',
      body: 'Obunaga 20% chegirma',
      isRead: true,
      refId: null,
    }),
  ]);

  await ds.destroy();

  console.log('\n✅ Seed tugadi:');
  console.log(
    `   Mualliflar: 3 · Kategoriyalar: 4 · Kolleksiyalar: 2 · Kitoblar: ${books.length} (audio+ebook)`,
  );
  console.log('   Bannerlar: 2 · Obuna tariflari: 2');
  console.log(`   Demo user: ${DEMO_PHONE} (OTP_DEMO_MODE=true bo'lsa kod javobda keladi)`);
  console.log("   + xarid, obuna, litsenziya, progress, saqlangan, xatcho'p, sharh, bildirishnoma");
  console.log(`\n   📱 Demo qurilma id: ${deviceId}`);
  console.log('   🔑 Demo qurilma RSA MAXFIY kaliti (delivery deshifrlash testi uchun):\n');
  console.log(privateKey);
}

main().catch((err) => {
  console.error('❌ Seed xatosi:', err);
  process.exit(1);
});
