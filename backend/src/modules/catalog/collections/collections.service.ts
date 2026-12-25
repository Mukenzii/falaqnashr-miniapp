import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseService } from '@common/services';
import { StorageService } from '@storage';
import { cached, RedisService } from '@redis';
import { PaginationDto } from '@common/dto';
import { Collection } from './collection.entity';

const CACHE_TTL = 300; // 5 daqiqa

@Injectable()
export class CollectionsService extends BaseService<Collection> {
  constructor(
    @InjectRepository(Collection)
    repository: Repository<Collection>,
    private readonly storage: StorageService,
    private readonly redis: RedisService,
  ) {
    super(repository, 'collection');
  }

  /** Ommaviy ro'yxatni kesh bilan qaytarish */
  async findPublicCollections(pagination: PaginationDto) {
    const key = `cache:collections:list:${JSON.stringify(pagination)}`;
    return cached(this.redis, key, CACHE_TTL, () => {
      return this.searchPaginate(
        pagination,
        ['name'],
        { isActive: true },
        { sortOrder: 'ASC', createdAt: 'DESC' },
      );
    });
  }

  /** Kolleksiya muqovasini yuklaydi va eskisini almashtiradi. */
  async setCover(id: string, file?: Express.Multer.File): Promise<Collection> {
    const collection = await this.findById(id);
    collection.coverUrl = await this.storage.replaceImage({
      folder: 'collections',
      file,
      previousUrl: collection.coverUrl,
    });
    return this.repository.save(collection);
  }
}
