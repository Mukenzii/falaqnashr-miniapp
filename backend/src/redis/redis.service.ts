import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';

/**
 * ioredis ustidan ozgina qulaylik qatlami. Asosiy klient `client` orqali
 * to'g'ridan-to'g'ri ham olinadi (masalan BullMQ keyingi bosqichda).
 */
@Injectable()
export class RedisService {
  constructor(@Inject(REDIS_CLIENT) public readonly client: Redis) {}

  get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  /** Qiymatni TTL (sekund) bilan saqlaydi; ttl berilmasa — muddatsiz. */
  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds && ttlSeconds > 0) {
      await this.client.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.client.set(key, value);
    }
  }

  async del(...keys: string[]): Promise<void> {
    if (keys.length) {
      await this.client.del(...keys);
    }
  }

  /**
   * Shablonga mos kalitlarni o'chiradi.
   *
   * `KEYS` emas, `SCAN`: `KEYS` butun bazani bitta buyruqda aylanib
   * chiqadi va shu vaqtda Redis boshqa hech kimga javob bermaydi.
   */
  async delByPattern(pattern: string): Promise<number> {
    let cursor = '0';
    let removed = 0;

    do {
      const [next, keys] = await this.client.scan(cursor, 'MATCH', pattern, 'COUNT', 200);
      cursor = next;
      if (keys.length) {
        removed += await this.client.del(...keys);
      }
    } while (cursor !== '0');

    return removed;
  }

  exists(key: string): Promise<number> {
    return this.client.exists(key);
  }

  /** Kalitning qolgan amal qilish vaqti (sekund); -2 yo'q, -1 muddatsiz. */
  ttl(key: string): Promise<number> {
    return this.client.ttl(key);
  }
}
