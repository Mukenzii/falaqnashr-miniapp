import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { StorageService } from '@storage';
import { RedisService } from '@redis';
import { Book } from '../books/book.entity';
import { Collection } from '../collections/collection.entity';
import { Banner } from './banner.entity';
import { BannerTarget } from './banner-target.enum';
import { BannersService } from './banners.service';
import { CreateBannerDto } from './dto/create-banner.dto';

function build(bookCount = 1, collectionCount = 1) {
  const repository = {
    create: jest.fn((x) => x),
    save: jest.fn((x) => Promise.resolve(x)),
    findOne: jest.fn(),
    createQueryBuilder: jest.fn(() => {
      const qb: any = {};
      for (const k of ['where', 'andWhere', 'orderBy', 'addOrderBy']) {
        qb[k] = jest.fn(() => qb);
      }
      qb.getMany = jest.fn().mockResolvedValue([]);
      return qb;
    }),
  } as unknown as Repository<Banner>;
  const bookRepo = {
    countBy: jest.fn().mockResolvedValue(bookCount),
  } as unknown as Repository<Book>;
  const collectionRepo = {
    countBy: jest.fn().mockResolvedValue(collectionCount),
  } as unknown as Repository<Collection>;
  // Kesh: get → miss (null), set → no-op (fn ishga tushadi).
  const redis = {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(undefined),
  } as unknown as RedisService;
  const service = new BannersService(
    repository,
    bookRepo,
    collectionRepo,
    {} as StorageService,
    redis,
    { enrich: jest.fn(async (banners: unknown[]) => banners) } as never,
  );
  return { service, repository, bookRepo };
}

const dto = (over: Partial<CreateBannerDto>): CreateBannerDto =>
  ({ title: { uz: 'Promo' }, targetType: BannerTarget.URL, ...over }) as CreateBannerDto;

describe('BannersService target validatsiyasi', () => {
  it("BOOK — targetBookId'siz 400", async () => {
    const { service } = build();
    await expect(service.create(dto({ targetType: BannerTarget.BOOK }))).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("BOOK — mavjud bo'lmagan kitob 400", async () => {
    const { service } = build(0);
    await expect(
      service.create(dto({ targetType: BannerTarget.BOOK, targetBookId: 'b1' })),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("URL — targetUrl'siz 400", async () => {
    const { service } = build();
    await expect(service.create(dto({ targetType: BannerTarget.URL }))).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("BOOK — to'g'ri bo'lsa saqlanadi va boshqa target maydonlari null", async () => {
    const { service, repository } = build();
    const result = await service.create(
      dto({ targetType: BannerTarget.BOOK, targetBookId: 'b1', targetUrl: 'http://x' as any }),
    );
    expect(repository.save).toHaveBeenCalled();
    expect(result.targetBookId).toBe('b1');
    expect(result.targetUrl).toBeNull();
    expect(result.targetCollectionId).toBeNull();
  });

  it('listPublic faol/oyna filtri bilan query quradi', async () => {
    const { service } = build();
    await expect(service.listPublic()).resolves.toEqual([]);
  });

  it('update — turga mos kelmaydigan target maydoni 400 (jimgina tashlamaydi)', async () => {
    const { service, repository } = build();
    (repository.findOne as jest.Mock).mockResolvedValue({
      id: 'x',
      targetType: BannerTarget.COLLECTION,
      targetCollectionId: 'c1',
      targetBookId: null,
      targetUrl: null,
    });
    // COLLECTION banner'ga targetType'siz targetBookId yuborilsa — rad etiladi.
    await expect(service.update('x', { targetBookId: 'b1' } as any)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
