import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Book } from '@modules/catalog/books/book.entity';
import { DEFAULT_REVIEW_MODERATION, visibleStatuses } from './review-moderation';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { LibraryService } from '@modules/library/library.service';
import { Review } from './review.entity';
import { ReviewsService } from './reviews.service';

describe('ReviewsService — "o\'qib bo\'lgandan keyin" qoidasi', () => {
  const templates = { send: jest.fn(async () => ({ sent: true, pushed: false })) };
  const query = jest.fn();
  const reviewRepo = {
    findOne: jest.fn(),
    create: jest.fn((x) => x),
    save: jest.fn((x) => Promise.resolve(x)),
  } as unknown as Repository<Review>;
  const bookRepo = {
    findOne: jest.fn(),
    manager: { query },
  } as unknown as Repository<Book>;
  const hasCompletedReading = jest.fn();
  const library = { hasCompletedReading } as unknown as LibraryService;
  const reviewSettings = {
    getModeration: jest.fn(async () => DEFAULT_REVIEW_MODERATION),
    // Testlar shart **yoqilgan** holatni tekshiradi; o'chiq holat
    // alohida testda.
    requiresCompletion: jest.fn(async () => true),
    getRewardRule: jest.fn(async () => ({ code: 'REVIEW', amount: 15, isActive: true })),
  };
  const service = new ReviewsService(
    reviewRepo,
    bookRepo,
    library,
    reviewSettings as never,
    { awardByRule: jest.fn(async () => ({ awarded: false, amount: 0 })) } as never,
    { emit: jest.fn() } as never,
    { record: jest.fn() } as never,
    { transaction: jest.fn() } as never,
    templates as never,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    templates.send.mockResolvedValue({ sent: true, pushed: false } as never);
    // `resetAllMocks` sozlama mock'larini ham tozalaydi — ularni
    // har testda qaytadan tiklaymiz, aks holda `getModeration()`
    // `undefined` qaytarardi.
    reviewSettings.getModeration.mockResolvedValue(DEFAULT_REVIEW_MODERATION);
    reviewSettings.requiresCompletion.mockResolvedValue(true);
    reviewSettings.getRewardRule.mockResolvedValue({
      code: 'REVIEW',
      amount: 15,
      isActive: true,
    } as never);
    // Testlarning aksariyati tugatish shartini emas, sharh
    // mantig'ini tekshiradi — standart "tugatilgan".
    hasCompletedReading.mockResolvedValue(true);
  });

  it('mavjud sharhni tahrirlash bloklanmaydi', async () => {
    // Shart o'chiq bo'lgan oylarda sharh qoldirgan odam o'z
    // matnini tuzata olishi kerak; aks holda eski sharhi ommaviy
    // qolib, uni faqat o'chirish mumkin bo'lardi.
    (bookRepo.findOne as jest.Mock).mockResolvedValue({
      id: 'b1',
      status: BookStatus.PUBLISHED,
    });
    hasCompletedReading.mockResolvedValue(false);
    (reviewRepo.save as jest.Mock).mockResolvedValue(undefined);
    (reviewRepo.findOne as jest.Mock)
      .mockResolvedValueOnce({ id: 'r1', bookId: 'b1', rating: 3, text: 'eski', user: null })
      .mockResolvedValueOnce({ id: 'r1', bookId: 'b1', rating: 5, text: 'yangi', user: null });

    const res = await service.upsert('u1', 'b1', { rating: 5, text: 'yangi' });

    expect(res).toBeDefined();
    expect(reviewRepo.save).toHaveBeenCalled();
  });

  it("sozlama o'chiq bo'lsa tugatilmagan kitobga ham sharh qoldiriladi", async () => {
    // Do'konga chiqish oynasi: backend ilovadan oldin yangilanadi.
    // Shart yoqiq bo'lsa, eski ilovadagi foydalanuvchi 403 olardi —
    // ayniqsa ko'p bobli audiokitobda, u yerda `chapterIndex` siz
    // progress hech qachon shartdan o'tmaydi.
    reviewSettings.requiresCompletion.mockResolvedValue(false);
    // `resetAllMocks` fabrikani ham tozalaydi — yangi sharh
    // yaratiladigan yo'lda uni tiklash kerak.
    (reviewRepo.create as jest.Mock).mockImplementation((x) => ({ ...x }));
    (bookRepo.findOne as jest.Mock).mockResolvedValue({
      id: 'b1',
      status: BookStatus.PUBLISHED,
    });
    hasCompletedReading.mockResolvedValue(false);
    (reviewRepo.save as jest.Mock).mockResolvedValue(undefined);
    (reviewRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'r1', bookId: 'b1', rating: 5, text: null, user: null });

    const res = await service.upsert('u1', 'b1', { rating: 5 });

    expect(res).toBeDefined();
    expect(reviewRepo.save).toHaveBeenCalled();
    // Sozlama o'chiq — progressni umuman so'ramaymiz.
    expect(hasCompletedReading).not.toHaveBeenCalled();
  });

  it('tugatilmagan kitobga sharh — 403 va `REVIEW_NOT_ALLOWED` kodi', async () => {
    (bookRepo.findOne as jest.Mock).mockResolvedValue({
      id: 'b1',
      status: BookStatus.PUBLISHED,
    });
    hasCompletedReading.mockResolvedValue(false);
    // Mavjud sharh yo'q — ya'ni bu **yangi** sharh.
    (reviewRepo.findOne as jest.Mock).mockResolvedValue(null);

    const error = await service.upsert('u1', 'b1', { rating: 5 }).catch((e) => e);

    expect(error).toBeInstanceOf(ForbiddenException);
    // Ilova xatoni matndan ajratmasligi kerak (til o'zgarsa buziladi).
    expect(error.getResponse()).toEqual({
      message: 'review.not_finished',
      code: 'REVIEW_NOT_ALLOWED',
    });
    expect(reviewRepo.save).not.toHaveBeenCalled();
  });

  it("kitob topilsa sharh qo'shiladi", async () => {
    (bookRepo.findOne as jest.Mock).mockResolvedValue({
      id: 'b1',
      status: BookStatus.PUBLISHED,
    });
    (reviewRepo.create as jest.Mock).mockImplementation((x) => ({ ...x }));
    (reviewRepo.save as jest.Mock).mockResolvedValue(undefined);
    (reviewRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'r1', bookId: 'b1', rating: 5, text: null, user: null });

    const res = await service.upsert('u1', 'b1', { rating: 5 });
    expect(res).toBeDefined();
  });

  it('chop etilmagan kitobga sharh — 404, tugatish tekshirilmaydi', async () => {
    (bookRepo.findOne as jest.Mock).mockResolvedValue(null);

    await expect(service.upsert('u1', 'b1', { rating: 5 })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(hasCompletedReading).not.toHaveBeenCalled();
  });

  it("yangi sharh — kitob ko'rsatkichi ko'rinadigan sharhlardan qayta hisoblanadi", async () => {
    (bookRepo.findOne as jest.Mock).mockResolvedValue({
      id: 'b1',
      status: BookStatus.PUBLISHED,
    });
    hasCompletedReading.mockResolvedValue(true);
    (reviewRepo.create as jest.Mock).mockImplementation((x) => ({ ...x }));
    (reviewRepo.save as jest.Mock).mockResolvedValue(undefined);
    (reviewRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(null) // mavjud sharh yo'q (yangi)
      .mockResolvedValueOnce({ id: 'r1', bookId: 'b1', rating: 5, text: null, user: null });

    await service.upsert('u1', 'b1', { rating: 5 });

    expect(query).toHaveBeenCalledTimes(1);
    // Delta arifmetikasi emas: yashirilgan sharh chiqarilgach
    // qancha qo'shib-ayirish kerakligi sharhning oldingi
    // ko'rinishiga bog'liq bo'lib qolardi.
    expect(query.mock.calls[0][0] as string).toContain('AVG(rating)');
    // Ro'yxat standart rejimdan keladi (`POST` → `PENDING` ham
    // ko'rinadi), qo'lda yozilmaydi.
    expect(query.mock.calls[0][1]).toEqual(['b1', visibleStatuses(DEFAULT_REVIEW_MODERATION.mode)]);
  });

  /**
   * #10: "O'tkan kunlar" da summary `1 sharh / 5.0` deyar, kitob
   * kartasi esa `2 sharh / 4.80` — ikki ekran bir xil kitob uchun
   * boshqa baho ko'rsatardi. Sabab: kitob ustuni
   * denormallashtirilgan va rejim bilan mos kelmay qolgan.
   *
   * Invariant: kitob ustunini qayta hisoblash va summary **bitta
   * manbadan** — `visibleStatuses` dan — holat ro'yxatini oladi.
   */
  it("kitob ustuni va summary bir xil holat ro'yxatini ishlatadi (#10)", async () => {
    (bookRepo.findOne as jest.Mock).mockResolvedValue({
      id: 'b1',
      status: 'PUBLISHED',
      accessType: 'FREE',
    });
    hasCompletedReading.mockResolvedValue(true);
    (reviewRepo.create as jest.Mock).mockImplementation((x) => ({ ...x }));
    (reviewRepo.save as jest.Mock).mockResolvedValue(undefined);
    (reviewRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'r1', bookId: 'b1', rating: 5, text: null, user: null });

    await service.upsert('u1', 'b1', { rating: 5 });
    const recalcStatuses = query.mock.calls[0][1][1];

    // Summary QueryBuilder orqali o'qiydi — `andWhere` ga
    // uzatilgan holat ro'yxatini ushlaymiz.
    const andWhere = jest.fn().mockReturnThis();
    (reviewRepo.createQueryBuilder as jest.Mock) = jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere,
      groupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([]),
    }));

    await service.summaryForBook('b1');
    const statusCall = andWhere.mock.calls.find((call) => 'statuses' in (call[1] ?? {}));

    expect(statusCall?.[1].statuses).toEqual(recalcStatuses);
  });

  it('yangi sharh `PENDING` holatda yoziladi', async () => {
    (bookRepo.findOne as jest.Mock).mockResolvedValue({
      id: 'b1',
      status: BookStatus.PUBLISHED,
    });
    (reviewRepo.create as jest.Mock).mockImplementation((x) => ({ ...x }));
    (reviewRepo.save as jest.Mock).mockResolvedValue(undefined);
    (reviewRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'r1', bookId: 'b1', rating: 5, text: null, user: null });

    await service.upsert('u1', 'b1', { rating: 5, text: 'Juda yaxshi kitob' });

    const saved = (reviewRepo.save as jest.Mock).mock.calls[0][0];
    expect(saved.status).toBe('PENDING');
    expect(saved.autoFlags).toEqual([]);
    expect(saved.moderationReason).toBeNull();
  });

  it('avto-moderatsiya havolani ushlab sharhni yashiradi', async () => {
    reviewSettings.getModeration.mockResolvedValue({
      mode: 'POST',
      auto: { isEnabled: true, bannedWords: [], hideLinks: true, hidePhoneNumbers: true },
    } as never);
    (bookRepo.findOne as jest.Mock).mockResolvedValue({
      id: 'b1',
      status: BookStatus.PUBLISHED,
    });
    (reviewRepo.create as jest.Mock).mockImplementation((x) => ({ ...x }));
    (reviewRepo.save as jest.Mock).mockResolvedValue(undefined);
    (reviewRepo.findOne as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'r1', bookId: 'b1', rating: 5, text: null, user: null });

    await service.upsert('u1', 'b1', { rating: 5, text: 'Arzon kitoblar: https://spam.uz' });

    const saved = (reviewRepo.save as jest.Mock).mock.calls[0][0];
    expect(saved.status).toBe('REJECTED');
    expect(saved.autoFlags).toEqual(['LINK']);
    expect(saved.moderationReason).toBe('AUTO: LINK');
    // Avto-qarorning egasi yo'q.
    expect(saved.moderatedById).toBeNull();
  });

  describe('admin javobi', () => {
    const baseReview = () => ({
      id: 'r1',
      userId: 'u1',
      bookId: 'b1',
      rating: 5,
      text: "Zo'r",
      adminReply: null,
      adminReplyAt: null,
      adminReplyById: null,
      adminReplyBy: null,
      user: { fullName: 'Ali' },
      book: { title: { uz: 'Kitob', ru: 'Книга' } },
    });

    it('birinchi javob — saqlanadi va egasiga REVIEW_REPLY bildirishnoma ketadi', async () => {
      const review = baseReview();
      (reviewRepo.findOne as jest.Mock).mockResolvedValue(review);

      const res = await service.reply('r1', 'admin1', { text: '  Rahmat!  ' });

      expect(review.adminReply).toBe('Rahmat!');
      expect(review.adminReplyById).toBe('admin1');
      expect(reviewRepo.save).toHaveBeenCalledWith(review);
      // Matn endi koddan emas, `REVIEW_REPLY` shablonidan
      // olinadi — admin uni adminkadan o'zgartira oladi.
      // Kitob nomi **ko'p tilli** uzatiladi: tarjima qabul
      // qiluvchining tilida, shablon render qilinadigan joyda
      // bajariladi.
      expect(templates.send).toHaveBeenCalledWith('REVIEW_REPLY', 'u1', {
        name: 'Ali',
        bookTitle: { uz: 'Kitob', ru: 'Книга' },
        bookId: 'b1',
      });
      expect(res.adminReply?.text).toBe('Rahmat!');
    });

    it('javobni tahrirlash — bildirishnoma qayta yuborilmaydi', async () => {
      const review = { ...baseReview(), adminReply: 'Eski', adminReplyAt: new Date() };
      (reviewRepo.findOne as jest.Mock).mockResolvedValue(review);

      await service.reply('r1', 'admin1', { text: 'Yangi' });

      expect(review.adminReply).toBe('Yangi');
      expect(templates.send).not.toHaveBeenCalled();
    });

    it('bildirishnoma xatosi javobni buzmaydi', async () => {
      (reviewRepo.findOne as jest.Mock).mockResolvedValue(baseReview());
      templates.send.mockRejectedValueOnce(new Error('FCM down') as never);

      await expect(service.reply('r1', 'admin1', { text: 'Ok' })).resolves.toBeDefined();
      expect(reviewRepo.save).toHaveBeenCalled();
    });

    it('sharh topilmasa — 404', async () => {
      (reviewRepo.findOne as jest.Mock).mockResolvedValue(null);
      await expect(service.reply('x', 'admin1', { text: 'Ok' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it("javob yo'q sharhdan javob o'chirish — 404", async () => {
      (reviewRepo.findOne as jest.Mock).mockResolvedValue(baseReview());
      await expect(service.removeReply('r1')).rejects.toBeInstanceOf(NotFoundException);
    });

    it("javobni o'chirish — maydonlar tozalanadi", async () => {
      const review = {
        ...baseReview(),
        adminReply: 'Eski',
        adminReplyAt: new Date(),
        adminReplyById: 'a',
      };
      (reviewRepo.findOne as jest.Mock).mockResolvedValue(review);

      const res = await service.removeReply('r1');

      expect(review.adminReply).toBeNull();
      expect(review.adminReplyById).toBeNull();
      expect(res.adminReply).toBeNull();
    });
  });
});
