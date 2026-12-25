import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseService } from '@common/services';
import { StorageService } from '@storage';
import { cached, RedisService } from '@redis';
import { Book } from '../books/book.entity';
import { Collection } from '../collections/collection.entity';
import { Banner } from './banner.entity';
import { BannerTarget } from './banner-target.enum';
import { BannerV2ProjectionService } from './banner-v2-projection.service';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';

/** Ommaviy banner ro'yxati keshi (sekund). */
const BANNER_CACHE_TTL = 30;

/** Target tekshiruvi uchun yetarli maydonlar (create yoki birlashtirilgan update). */
interface TargetFields {
  targetBookId?: string | null;
  targetCollectionId?: string | null;
  targetUrl?: string | null;
}

@Injectable()
export class BannersService extends BaseService<Banner> {
  constructor(
    @InjectRepository(Banner)
    repository: Repository<Banner>,
    @InjectRepository(Book)
    private readonly bookRepo: Repository<Book>,
    @InjectRepository(Collection)
    private readonly collectionRepo: Repository<Collection>,
    private readonly storage: StorageService,
    private readonly redis: RedisService,
    private readonly v2Projection: BannerV2ProjectionService,
  ) {
    super(repository, 'banner');
  }

  /**
   * Ommaviy: faol va aksiya oynasi ichidagi bannerlar (mobil bosh sahifa
   * karusel). 30s keshlangan — bosh sahifaga eng ko'p trafik tushadi.
   *
   * v2 maydonlari ham **kesh ichida** biriktiriladi: ular
   * foydalanuvchidan mustaqil, tashqarida qolsa har so'rovda ikkita
   * qo'shimcha so'rov ketardi. Auditoriya filtri esa keshdan keyin —
   * u foydalanuvchiga bog'liq.
   */
  listPublic(): Promise<Banner[]> {
    return cached(this.redis, 'cache:banners:public', BANNER_CACHE_TTL, async () => {
      const now = new Date();
      const banners = await this.repository
        .createQueryBuilder('b')
        .where('b.isActive = true')
        // Rasmsiz banner karuselда buziq chiqmasligi uchun imageUrl majburiy.
        .andWhere('b.imageUrl IS NOT NULL')
        .andWhere('(b.startsAt IS NULL OR b.startsAt <= :now)', { now })
        .andWhere('(b.endsAt IS NULL OR b.endsAt >= :now)', { now })
        .orderBy('b.sortOrder', 'ASC')
        .addOrderBy('b.createdAt', 'DESC')
        .getMany();
      return this.v2Projection.enrich(banners);
    });
  }

  /** Yangi banner (target `targetType`ga mos va mavjudligi tekshiriladi). */
  async create(dto: CreateBannerDto): Promise<Banner> {
    await this.assertTarget(dto.targetType, dto);
    const banner = this.repository.create({
      title: dto.title,
      subtitle: dto.subtitle ?? null,
      targetType: dto.targetType,
      targetBookId: dto.targetType === BannerTarget.BOOK ? dto.targetBookId! : null,
      targetCollectionId:
        dto.targetType === BannerTarget.COLLECTION ? dto.targetCollectionId! : null,
      targetUrl: dto.targetType === BannerTarget.URL ? dto.targetUrl! : null,
      sortOrder: dto.sortOrder ?? 0,
      isActive: dto.isActive ?? true,
      startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
    });
    return this.repository.save(banner);
  }

  /** Bannerni yangilash (target o'zgarsa qayta tekshiriladi). */
  async update(id: string, dto: UpdateBannerDto): Promise<Banner> {
    const banner = await this.findById(id);

    const targetTouched =
      dto.targetType !== undefined ||
      dto.targetBookId !== undefined ||
      dto.targetCollectionId !== undefined ||
      dto.targetUrl !== undefined;
    if (targetTouched) {
      const targetType = dto.targetType ?? banner.targetType;
      // Effektiv turga mos kelmaydigan target maydoni berilsa — jimgina
      // tashlab yubormaymiz, aniq xato qaytaramiz.
      if (
        (targetType !== BannerTarget.BOOK && dto.targetBookId !== undefined) ||
        (targetType !== BannerTarget.COLLECTION && dto.targetCollectionId !== undefined) ||
        (targetType !== BannerTarget.URL && dto.targetUrl !== undefined)
      ) {
        throw new BadRequestException('common.invalid_reference');
      }
      const merged: TargetFields = {
        targetBookId: dto.targetBookId ?? banner.targetBookId,
        targetCollectionId: dto.targetCollectionId ?? banner.targetCollectionId,
        targetUrl: dto.targetUrl ?? banner.targetUrl,
      };
      await this.assertTarget(targetType, merged);
      banner.targetType = targetType;
      banner.targetBookId = targetType === BannerTarget.BOOK ? (merged.targetBookId ?? null) : null;
      banner.targetCollectionId =
        targetType === BannerTarget.COLLECTION ? (merged.targetCollectionId ?? null) : null;
      banner.targetUrl = targetType === BannerTarget.URL ? (merged.targetUrl ?? null) : null;
    }

    if (dto.title !== undefined) banner.title = dto.title;
    if (dto.subtitle !== undefined) banner.subtitle = dto.subtitle ?? null;
    if (dto.sortOrder !== undefined) banner.sortOrder = dto.sortOrder;
    if (dto.isActive !== undefined) banner.isActive = dto.isActive;
    if (dto.startsAt !== undefined) {
      banner.startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    }
    if (dto.endsAt !== undefined) {
      banner.endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    }

    return this.repository.save(banner);
  }

  /** Banner rasmini yuklaydi va eskisini almashtiradi. */
  async setImage(id: string, file?: Express.Multer.File): Promise<Banner> {
    const banner = await this.findById(id);
    banner.imageUrl = await this.storage.replaceImage({
      folder: 'banners',
      file,
      previousUrl: banner.imageUrl,
    });
    return this.repository.save(banner);
  }

  /** Target `targetType`ga mos maydon to'ldirilgan va (BOOK/COLLECTION) mavjudligini tekshiradi. */
  private async assertTarget(type: BannerTarget, fields: TargetFields): Promise<void> {
    if (type === BannerTarget.BOOK) {
      if (!fields.targetBookId || !(await this.bookRepo.countBy({ id: fields.targetBookId }))) {
        throw new BadRequestException('common.invalid_reference');
      }
    } else if (type === BannerTarget.COLLECTION) {
      if (
        !fields.targetCollectionId ||
        !(await this.collectionRepo.countBy({ id: fields.targetCollectionId }))
      ) {
        throw new BadRequestException('common.invalid_reference');
      }
    } else if (type === BannerTarget.URL) {
      if (!fields.targetUrl) {
        throw new BadRequestException('common.invalid_reference');
      }
    }
  }
}
