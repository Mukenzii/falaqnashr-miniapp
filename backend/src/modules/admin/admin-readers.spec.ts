import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminReadersService } from './admin-readers.service';
import { TopReadersBy } from './dto/readers-query.dto';

/** Foydalanuvchi faolligi va top o'quvchilar (B18). SQL prod nusxasida tekshirilgan. */
describe('AdminReadersService', () => {
  it('karta: yig‘indilar, kitoblar va grafik', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ id: 'u1' }])
      .mockResolvedValueOnce([
        {
          last_active_day: '2026-12-14',
          app_days_30: 27,
          reading_days_30: 20,
          minutes_today: 146,
          minutes_7: 1084,
          minutes_30: 2841,
          minutes_total: 2841,
          streak_current: 20,
          streak_best: 20,
        },
      ])
      .mockResolvedValueOnce([{ started: 10, finished: 7, in_progress: 3 }])
      .mockResolvedValueOnce([
        {
          book_id: 'b1',
          title: { uz: 'Yusufning qizi' },
          format: 'AUDIO',
          percent: '83.54',
          last_read_at: '2026-12-14T06:11:46Z',
          finished_at: null,
        },
      ])
      .mockResolvedValueOnce([{ date: '2026-12-14', minutes: 146 }]);
    const service = new AdminReadersService({ query } as never);

    const card = await service.userActivity('u1', { days: 7 });

    expect(card).toMatchObject({
      lastActiveDay: '2026-12-14',
      appDays30: 27,
      readingDays30: 20,
      minutes: { today: 146, last7: 1084, last30: 2841, total: 2841 },
      streak: { current: 20, best: 20 },
      books: { started: 10, finished: 7, inProgress: 3 },
      series: [{ date: '2026-12-14', minutes: 146 }],
    });
    expect(card.recentBooks[0]).toMatchObject({ bookId: 'b1', percent: 83.54, format: 'AUDIO' });
    expect(query.mock.calls[4][1]).toEqual(['u1', 7]);
  });

  it('karta: topilmagan foydalanuvchi — 404', async () => {
    const service = new AdminReadersService({ query: jest.fn().mockResolvedValue([]) } as never);
    await expect(service.userActivity('u404', { days: 30 })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('top o‘quvchilar: tartib, parametrlar va xaritalash', async () => {
    const query = jest.fn().mockResolvedValue([
      {
        user_id: 'u1',
        full_name: 'Ali',
        phone: '+998901234567',
        minutes: 2841,
        books_finished: 7,
        reading_days: 20,
        streak_current: 20,
      },
    ]);
    const service = new AdminReadersService({ query } as never);

    const [row] = await service.topReaders({
      by: TopReadersBy.BOOKS,
      limit: 5,
      from: '2026-11-13',
      to: '2026-12-14',
    });

    expect(row).toEqual({
      userId: 'u1',
      fullName: 'Ali',
      phone: '+998901234567',
      minutes: 2841,
      booksFinished: 7,
      readingDays: 20,
      streakCurrent: 20,
    });
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('ORDER BY books_finished DESC, minutes DESC');
    expect(sql).toContain('u.deleted_at IS NULL');
    expect(params).toEqual(['2026-11-13', '2026-12-14', 'USER', 5]);
  });

  it.each([[{ from: '2026-02-30' }], [{ from: '2026-12-10', to: '2026-12-01' }]])(
    'noto‘g‘ri davr — 400 (%o)',
    async (range) => {
      const query = jest.fn();
      const service = new AdminReadersService({ query } as never);
      await expect(
        service.topReaders({ by: TopReadersBy.MINUTES, limit: 5, ...range }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(query).not.toHaveBeenCalled();
    },
  );
});
