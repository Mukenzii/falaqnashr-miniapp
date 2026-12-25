import { Global, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { ModuleRef } from '@nestjs/core';
import { REDIS_CLIENT } from './redis.constants';
import { RedisService } from './redis.service';

/**
 * Global Redis moduli — bitta umumiy ioredis ulanishini taqdim etadi.
 * `lazyConnect` tufayli Redis ishlamasa ham ilova ko'tariladi; ulanish
 * birinchi buyruqda quriladi.
 */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Redis => {
        const logger = new Logger('Redis');
        const client = new Redis({
          host: config.get<string>('redis.host'),
          port: config.get<number>('redis.port'),
          password: config.get<string>('redis.password'),
          // Muhitlar bitta Redis serverini bo'lishsa ham kalitlari
          // aralashmasin (OTP, keshlar).
          db: config.get<number>('redis.db'),
          lazyConnect: true,
          maxRetriesPerRequest: 2,
        });
        client.on('connect', () => logger.log('Redis ulandi'));
        client.on('error', (err) => logger.error(`Redis xato: ${err.message}`));
        return client;
      },
    },
    RedisService,
  ],
  exports: [REDIS_CLIENT, RedisService],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(private readonly moduleRef: ModuleRef) {}

  async onApplicationShutdown(): Promise<void> {
    const client = this.moduleRef.get<Redis>(REDIS_CLIENT, { strict: false });
    if (client && client.status !== 'end') {
      await client.quit().catch(() => undefined);
    }
  }
}
