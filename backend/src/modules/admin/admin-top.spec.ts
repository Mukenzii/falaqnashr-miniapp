import { BadRequestException } from '@nestjs/common';
import { AdminTopService } from './admin-top.service';
import { TopBooksBy } from './dto/stats-query.dto';

/** Top kitoblar/kategoriyalar (B19). SQL prod nusxasida tekshirilgan — bu yerda xaritalash va davr. */
describe('AdminTopService', () => {
  const row = {
    book_id: 'b1',
    title: { uz: 'Yusufning qizi' },
    avg_rating: 4.61,
    review_count: 119,
    readers: 273,
    minutes: 12207,
    completions: 114,
    sales_count: 0,
    revenue: '0',
  };

  const build = (rows: unknown[] = [row]) => {
    const query = jest.fn().mockResolvedValue(rows);
    return { service: new AdminTopService({ query } as never), query };
  };

  it('standart — o‘quvchilar bo‘yicha, qatorda barcha ko‘rsatkichlar', async () => {
    const { service, query } = build();

    const [book] = await service.topBooks({ limit: 10 } as never);

    expect(book).toEqual({
      bookId: 'b1',
      title: { uz: 'Yusufning qizi' },
      avgRating: 4.61,
      reviewCount: 119,
      readers: 273,
      minutes: 12207,
      completions: 114,
      salesCount: 0,
      revenue: 0,
    });
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('ORDER BY readers DESC, minutes DESC');
    expect(params).toEqual([null, null, 10]);
  });

  it('reyting — faqat nashr qilingan va kamida 3 sharhli', async () => {
    const { service, query } = build();

    await service.topBooks({ by: TopBooksBy.RATING, limit: 5 } as never);

    const [sql] = query.mock.calls[0];
    expect(sql).toContain("b.status = 'PUBLISHED'");
    expect(sql).toContain('review_count >= 3');
  });

  it('kategoriya: davr parametr sifatida', async () => {
    const { service, query } = build([
      {
        category_id: 'c1',
        name: { uz: 'Badiiy' },
        readers: 162,
        minutes: 38880,
        completions: 157,
        sales_count: 0,
        revenue: 0,
      },
    ]);

    const [category] = await service.topCategories({
      by: TopBooksBy.MINUTES,
      limit: 5,
      from: '2026-11-14',
      to: '2026-12-14',
    } as never);

    expect(category).toMatchObject({ categoryId: 'c1', readers: 162, minutes: 38880 });
    expect(query.mock.calls[0][1]).toEqual(['2026-11-14', '2026-12-14', 5]);
    expect(query.mock.calls[0][0]).toContain('ORDER BY minutes DESC');
  });

  it.each([[{ from: '2026-02-30' }], [{ from: '2026-12-10', to: '2026-12-01' }]])(
    'noto‘g‘ri davr — 400 (%o)',
    async (range) => {
      const { service, query } = build();
      await expect(service.topBooks({ limit: 5, ...range } as never)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(query).not.toHaveBeenCalled();
    },
  );
});
