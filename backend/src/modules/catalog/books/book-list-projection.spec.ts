import { BookFormat } from './book-format.enum';

/**
 * Ro'yxat javoblari ham v2 proyeksiyasidan o'tishi kerak: "Tez orada"
 * formatining nashri kartochkada qolsa, ilova "Tinglash" tugmasini
 * ko'rsatib, `POST /content` xato berardi (BACKEND_API.md §3.17).
 */
describe('BooksService — ro’yxatlarda v2 proyeksiyasi', () => {
  const ID = 'b1111111-1111-4111-8111-111111111111';

  let attach: jest.Mock;
  let order: string[];
  let books: { id: string; editions: { format: BookFormat; toc: unknown }[] }[];
  let service: any;

  const build = async () => {
    order = [];
    books = [{ id: ID, editions: [{ format: BookFormat.EBOOK, toc: [{ title: 'bob' }] }] }];
    attach = jest.fn(async (list: unknown[]) => {
      order.push('attach');
      return list;
    });

    const qb = {
      andWhere: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[{ id: ID }], 1]),
    };

    const { BooksService } = await import('./books.service');
    return new BooksService(
      {
        createQueryBuilder: jest.fn(() => qb),
        find: jest.fn(async () => {
          order.push('find');
          return books;
        }),
      } as never,
      {} as never,
      {} as never,
      {} as never,
      { attach } as never,
      { invalidate: jest.fn(), key: (id: string) => id } as never,
      {
        getRules: jest.fn().mockResolvedValue({ latinCyrillic: true, pairs: [], synonyms: [] }),
      } as never,
    );
  };

  it("ommaviy ro'yxat proyeksiyadan o'tadi", async () => {
    service = await build();

    await service.listPublic({ page: 1, limit: 20, skip: 0 });

    expect(attach).toHaveBeenCalledWith(books, { forAdmin: undefined });
  });

  // Adminka nashrni boshqarishi kerak — undan yashirilmaydi.
  it("admin ro'yxatida forAdmin uzatiladi", async () => {
    service = await build();

    await service.listAdmin({ page: 1, limit: 20, skip: 0 });

    expect(attach).toHaveBeenCalledWith(books, { forAdmin: true });
  });

  // `chapterCount` EBOOK uchun aynan `toc` uzunligidan olinadi, ya'ni
  // mundarija tozalanishidan oldin hisoblanishi shart.
  it('proyeksiya mundarija tozalanishidan oldin ishlaydi', async () => {
    service = await build();

    const result = await service.listPublic({ page: 1, limit: 20, skip: 0 });

    expect(order).toEqual(['find', 'attach']);
    expect(result.items[0].editions[0].toc).toBeNull();
  });
});
