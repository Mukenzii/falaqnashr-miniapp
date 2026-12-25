import { ConflictException, NotFoundException } from '@nestjs/common';
import { PaginationDto } from '@common/dto';
import { SeriesService } from './series.service';

const A = 'aaaaaaaa-1111-4111-8111-111111111111';
const B = 'bbbbbbbb-2222-4222-8222-222222222222';

describe('SeriesService', () => {
  let repo: Record<string, any>;
  let metaRepo: Record<string, jest.Mock>;
  let transaction: jest.Mock;
  let qb: Record<string, jest.Mock>;
  let txManager: Record<string, jest.Mock>;
  let rawRows: { seriesId: string; count: string }[];
  let service: SeriesService;

  beforeEach(() => {
    rawRows = [];
    qb = {
      innerJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockImplementation(() => Promise.resolve(rawRows)),
    };
    metaRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(qb),
      update: jest.fn().mockResolvedValue(undefined),
    };
    // O'chirish tranzaksiya ichida, turkum qatori qulflangan holda
    // boradi — mock o'sha managerni beradi.
    transaction = jest.fn((cb) => cb(txManager));
    txManager = {
      findOne: jest.fn().mockResolvedValue({ id: A, name: { uz: 'Turkum' } }),
      update: jest.fn().mockResolvedValue(undefined),
      softRemove: jest.fn().mockResolvedValue(undefined),
      getRepository: jest.fn().mockReturnValue(metaRepo),
    };
    repo = {
      findOne: jest.fn().mockResolvedValue({ id: A, name: { uz: 'Turkum' } }),
      softRemove: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(),
      manager: { transaction },
    };
    service = new SeriesService(repo as never, metaRepo as never);
  });

  describe('bookCount', () => {
    it("sanoq hisoblanadi va matndan songa o'giriladi", async () => {
      rawRows = [{ seriesId: A, count: '3' }];
      jest
        .spyOn(service, 'searchPaginate')
        .mockResolvedValue({ items: [{ id: A }, { id: B }] } as never);

      const page = await service.paginateWithCounts(new PaginationDto());

      expect(page.items[0].bookCount).toBe(3);
    });

    // `GROUP BY` kitobi yo'q turkum uchun qator qaytarmaydi.
    it("kitobi yo'q turkum 0 oladi", async () => {
      rawRows = [{ seriesId: A, count: '3' }];
      jest
        .spyOn(service, 'searchPaginate')
        .mockResolvedValue({ items: [{ id: A }, { id: B }] } as never);

      const page = await service.paginateWithCounts(new PaginationDto());

      expect(page.items[1].bookCount).toBe(0);
    });

    // Har turkum uchun alohida count() qilinsa, 20 elementli sahifa
    // 20 ta so'rov bo'lardi.
    it("butun sahifa uchun bitta so'rov", async () => {
      jest
        .spyOn(service, 'searchPaginate')
        .mockResolvedValue({ items: [{ id: A }, { id: B }] } as never);

      await service.paginateWithCounts(new PaginationDto());

      expect(metaRepo.createQueryBuilder).toHaveBeenCalledTimes(1);
    });

    // O'chirilgan kitob turkumda ko'rinmasligi kerak.
    it("so'rov o'chirilgan kitoblarni chiqarib tashlaydi", async () => {
      jest.spyOn(service, 'searchPaginate').mockResolvedValue({ items: [{ id: A }] } as never);

      await service.paginateWithCounts(new PaginationDto());

      expect(qb.innerJoin).toHaveBeenCalledWith(
        'books',
        'book',
        expect.stringContaining('deleted_at IS NULL'),
      );
    });

    it("bo'sh sahifada so'rov qilinmaydi", async () => {
      jest.spyOn(service, 'searchPaginate').mockResolvedValue({ items: [] } as never);

      await service.paginateWithCounts(new PaginationDto());

      expect(metaRepo.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  describe('removeSeries', () => {
    it("kitobi bor turkum o'chirilmaydi (409)", async () => {
      rawRows = [{ seriesId: A, count: '2' }];

      await expect(service.removeSeries(A)).rejects.toBeInstanceOf(ConflictException);
      expect(txManager.softRemove).not.toHaveBeenCalled();
    });

    it("bo'sh turkum o'chiriladi", async () => {
      await service.removeSeries(A);

      expect(txManager.softRemove).toHaveBeenCalled();
    });

    it('turkum topilmasa 404', async () => {
      txManager.findOne.mockResolvedValue(null);

      await expect(service.removeSeries(A)).rejects.toBeInstanceOf(NotFoundException);
    });

    // Turkum soft-delete qilinadi, ya'ni FK `RESTRICT` hech qachon
    // ishlamaydi: bir admin o'chirayotganda ikkinchisi kitob qo'shib
    // ulgurmasligi uchun qator qulflanadi.
    it('turkum qatori pessimistic_write bilan qulflanadi', async () => {
      await service.removeSeries(A);

      expect(txManager.findOne.mock.calls[0][1]).toMatchObject({
        lock: { mode: 'pessimistic_write' },
      });
    });

    it("tekshiruv va o'chirish bitta tranzaksiyada", async () => {
      await service.removeSeries(A);

      expect(transaction).toHaveBeenCalledTimes(1);
    });

    // Qolgan meta qatorlari (o'chirilgan kitoblarniki) o'chirilgan
    // turkumga ishora qilib turmasin.
    it("qolgan bog'lanishlar uziladi", async () => {
      await service.removeSeries(A);

      expect(txManager.update).toHaveBeenCalledWith(
        expect.anything(),
        { seriesId: A },
        { seriesId: null, seriesIndex: null },
      );
    });
  });
});
