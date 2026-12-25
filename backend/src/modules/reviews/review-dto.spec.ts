import { ReviewDto } from './dto/review.dto';
import { ReviewStatus } from './review-status.enum';

/**
 * Moderatsiya holati va sababi — **faqat o'z sharhida**
 * (§3.24, B5.2 javobi 2026-11-05).
 *
 * Nega test: `PRE` rejimida rad etilgan sharh muallifning o'ziga
 * ko'rinib turadi va u nega rad etilganini bilishi kerak — aks
 * holda tuzatib qayta yuborolmaydi. Begona odam uchun esa ikkisi
 * ham `null`: boshqa odamning sharhi nega yashirilgani unga
 * tegishli emas.
 */
describe('ReviewDto.from — moderatsiya maydonlari', () => {
  const review = (over: Record<string, unknown> = {}) =>
    ({
      id: 'r-1',
      bookId: 'b-1',
      userId: 'u-1',
      rating: 5,
      text: 'Matn',
      createdAt: new Date(),
      status: ReviewStatus.REJECTED,
      moderationReason: 'Havola bor',
      ...over,
    }) as never;

  it("o'z sharhida holat va sabab qaytadi", () => {
    const dto = ReviewDto.from(review(), 'u-1');

    expect(dto.isMyReview).toBe(true);
    expect(dto.status).toBe(ReviewStatus.REJECTED);
    expect(dto.moderationReason).toBe('Havola bor');
  });

  it('begona sharhda ikkisi ham `null`', () => {
    const dto = ReviewDto.from(review(), 'boshqa-odam');

    expect(dto.isMyReview).toBe(false);
    expect(dto.status).toBeNull();
    expect(dto.moderationReason).toBeNull();
  });

  it('tokensiz so‘rovda ham `null`', () => {
    const dto = ReviewDto.from(review());

    expect(dto.status).toBeNull();
    expect(dto.moderationReason).toBeNull();
  });

  it("sababi yo'q sharhda `null` (undefined emas)", () => {
    const dto = ReviewDto.from(
      review({ status: ReviewStatus.PENDING, moderationReason: undefined }),
      'u-1',
    );

    expect(dto.status).toBe(ReviewStatus.PENDING);
    expect(dto.moderationReason).toBeNull();
  });
});
