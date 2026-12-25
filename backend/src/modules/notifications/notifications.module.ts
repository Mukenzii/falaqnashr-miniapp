import { Module, OnModuleInit } from '@nestjs/common';
import { InjectQueue, BullModule } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Queue } from 'bullmq';
import { User } from '@modules/users/entities/user.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { Device } from '@modules/devices/device.entity';
import { AccessModule } from '@modules/access/access.module';
import { License } from '@modules/licensing/license.entity';
import { ReadingProgress } from '@modules/library/reading-progress.entity';
import { AuditModule } from '@modules/audit/audit.module';
import { SettingsModule } from '@modules/settings/settings.module';
import { Notification } from './notification.entity';
import { NotificationPreference } from './notification-preference.entity';
import { FcmService } from './fcm.service';
import { NotificationTemplateService } from './notification-template.service';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { AdminNotificationsController } from './admin-notifications.controller';
import { NotificationsProcessor } from './notifications.processor';
import {
  LICENSE_EXPIRY_JOB,
  NOTIFICATIONS_QUEUE,
  REMINDER_JOB,
  SUBSCRIPTION_EXPIRY_JOB,
} from './notifications.constants';

/**
 * Bildirishnoma moduli — FCM push + in-app + sozlamalar. Hammaga yuborish va
 * kunlik litsenziya-muddati / o'qish eslatmasi skanerlari BullMQ'da (og'ir ishlar
 * background'da).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Notification,
      NotificationPreference,
      User,
      Device,
      License,
      ReadingProgress,
      Book,
    ]),
    BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
    // Eslatma skaneri kitobga kirishni (obuna/xarid) tekshiradi.
    AccessModule,
    // Kengaytirilgan yuborish: jim soatlar, shablonlar va
    // darajalar sozlamasi hamda audit jurnali.
    // `GamificationModule` **import qilinmaydi**: u o'zi shu
    // modulga bog'liq (yutuq bildirishnomalari), teskari
    // yo'nalish aylanma bog'liqlik bo'lardi — darajalar ro'yxati
    // sozlamadan to'g'ridan-to'g'ri o'qiladi.
    SettingsModule,
    AuditModule,
  ],
  controllers: [NotificationsController, AdminNotificationsController],
  providers: [
    FcmService,
    NotificationsService,
    NotificationTemplateService,
    NotificationsProcessor,
  ],
  exports: [NotificationsService, NotificationTemplateService],
})
export class NotificationsModule implements OnModuleInit {
  constructor(
    @InjectQueue(NOTIFICATIONS_QUEUE)
    private readonly queue: Queue,
  ) {}

  /** Kunlik skanerlarni ro'yxatga oladi (idempotent): litsenziya + eslatma. */
  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      LICENSE_EXPIRY_JOB,
      { pattern: '0 9 * * *' }, // har kuni 09:00
      { name: LICENSE_EXPIRY_JOB },
    );
    await this.queue.upsertJobScheduler(
      REMINDER_JOB,
      { pattern: '0 10 * * *' }, // har kuni 10:00
      { name: REMINDER_JOB },
    );
    await this.queue.upsertJobScheduler(
      SUBSCRIPTION_EXPIRY_JOB,
      { pattern: '0 11 * * *' }, // har kuni 11:00
      { name: SUBSCRIPTION_EXPIRY_JOB },
    );
  }
}
