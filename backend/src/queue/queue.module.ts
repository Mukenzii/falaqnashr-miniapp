import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';

/**
 * BullMQ ildiz ulanishi (Redis) — bir joyda, global. Navbatlardan
 * foydalanadigan modullar (content, notifications) faqat
 * `BullModule.registerQueue(...)` qiladi; ildiz konfiguratsiyasi shu yerda.
 */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('redis.host'),
          port: config.get<number>('redis.port'),
          password: config.get<string>('redis.password'),
          // Navbatlar ham alohida: aks holda staging worker'i prod
          // navbatidagi ishni olib bajarib yuborardi.
          db: config.get<number>('redis.db'),
        },
      }),
    }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
