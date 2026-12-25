import { ConfigService } from '@nestjs/config';
import { Book } from '@modules/catalog/books/book.entity';
import { BookStatus } from '@modules/catalog/books/book-status.enum';
import { BookAccessType } from '@modules/catalog/books/book-access-type.enum';
import { PurchaseService } from '@modules/purchase/purchase.service';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { UsersService } from '@modules/users/users.service';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { AccessService } from './access.service';

function bookWith(accessType: BookAccessType, status = BookStatus.PUBLISHED): Book {
  return { id: 'b1', status, accessType } as Book;
}

describe('AccessService', () => {
  const hasPaid = jest.fn();
  const getActive = jest.fn();
  const getActiveExpiryForFormat = jest.fn();
  const purchases = { hasPaid } as unknown as PurchaseService;
  const subscriptions = {
    getActive,
    getActiveExpiryForFormat,
  } as unknown as SubscriptionsService;
  const users = {
    findById: jest.fn().mockResolvedValue({ phone: '+998900000000' }),
  } as unknown as UsersService;
  const config = { get: () => [] } as unknown as ConfigService;
  const access = new AccessService(purchases, subscriptions, users, config);

  beforeEach(() => jest.resetAllMocks());

  it("chop etilmagan kitobga kirish yo'q", async () => {
    const book = bookWith(BookAccessType.FREE, BookStatus.DRAFT);
    expect(await access.canAccess('u1', book)).toBe(false);
  });

  it('FREE kitob hammaga ochiq', async () => {
    expect(await access.canAccess('u1', bookWith(BookAccessType.FREE))).toBe(true);
  });

  it('PURCHASE — faqat sotib olgan', async () => {
    hasPaid.mockResolvedValueOnce(true);
    expect(await access.canAccess('u1', bookWith(BookAccessType.PURCHASE))).toBe(true);
    hasPaid.mockResolvedValueOnce(false);
    expect(await access.canAccess('u1', bookWith(BookAccessType.PURCHASE))).toBe(false);
  });

  it('SUBSCRIPTION — faol obuna + muddati litsenziyaga uzatiladi', async () => {
    const expiresAt = new Date(Date.now() + 5 * 86_400_000);
    getActive.mockResolvedValueOnce({ expiresAt });
    const result = await access.resolveAccess('u1', bookWith(BookAccessType.SUBSCRIPTION));
    expect(result.allowed).toBe(true);
    expect(result.accessExpiresAt).toBe(expiresAt);

    getActive.mockResolvedValueOnce(null);
    expect(await access.canAccess('u1', bookWith(BookAccessType.SUBSCRIPTION))).toBe(false);
  });

  describe("SUBSCRIPTION — format bo'yicha ajratish", () => {
    const subBook = () => bookWith(BookAccessType.SUBSCRIPTION);
    const soon = () => new Date(Date.now() + 5 * 86_400_000);

    it('audio obunachi AUDIO ni oladi', async () => {
      const expiresAt = soon();
      getActiveExpiryForFormat.mockResolvedValueOnce(expiresAt);

      const result = await access.resolveAccess('u1', subBook(), BookFormat.AUDIO);

      expect(result.allowed).toBe(true);
      expect(result.accessExpiresAt).toBe(expiresAt);
      expect(getActiveExpiryForFormat).toHaveBeenCalledWith('u1', BookFormat.AUDIO);
    });

    it('audio obunachiga EBOOK rad etiladi va sabab FORMAT_NOT_COVERED', async () => {
      getActiveExpiryForFormat.mockResolvedValueOnce(null); // bu formatni qamramaydi
      getActive.mockResolvedValueOnce({ expiresAt: soon() }); // lekin obunasi bor

      const result = await access.resolveAccess('u1', subBook(), BookFormat.EBOOK);

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('FORMAT_NOT_COVERED');
    });

    it("obunasi umuman yo'q bo'lsa — sabab berilmaydi (oddiy rad)", async () => {
      getActiveExpiryForFormat.mockResolvedValueOnce(null);
      getActive.mockResolvedValueOnce(null);

      const result = await access.resolveAccess('u1', subBook(), BookFormat.EBOOK);

      expect(result.allowed).toBe(false);
      expect(result.reason).toBeUndefined();
    });

    it('format berilmasa — eski xatti-harakat (format tekshiruvi chaqirilmaydi)', async () => {
      getActive.mockResolvedValueOnce({ expiresAt: soon() });

      const result = await access.resolveAccess('u1', subBook());

      expect(result.allowed).toBe(true);
      expect(getActiveExpiryForFormat).not.toHaveBeenCalled();
    });
  });
});
