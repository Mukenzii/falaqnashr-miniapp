import { join } from 'path';
import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { HeaderResolver, I18nModule, QueryResolver } from 'nestjs-i18n';
import configuration from '@config/configuration';
import { envValidationSchema } from '@config/env.validation';
import { buildTypeOrmOptions } from '@config/typeorm.config';
import { AllExceptionsFilter, JwtAuthGuard, RolesGuard, TransformInterceptor } from '@common';
import { i18nValidationExceptionFactory } from '@common/validation/i18n-validation.factory';
import { TelegramModule } from '@common/telegram';
import { RedisModule } from '@redis';
import { StorageModule } from '@storage';
import { QueueModule } from './queue/queue.module';
import { UsersModule } from '@modules/users/users.module';
import { AuthModule } from '@modules/auth/auth.module';
import { TelegramBotModule } from '@modules/telegram-bot/telegram-bot.module';
import { CatalogModule } from '@modules/catalog/catalog.module';
import { BookRequestsModule } from '@modules/catalog/book-requests/book-requests.module';
import { SearchModule } from '@modules/search/search.module';
import { GamificationModule } from '@modules/gamification/gamification.module';
import { SocialModule } from '@modules/social/social.module';
import { DevicesModule } from '@modules/devices/devices.module';
import { ContentModule } from '@modules/content/content.module';
import { PaymentModule } from '@modules/payment/payment.module';
import { PaymentsModule } from '@modules/payments/payments.module';
import { PromoCodesModule } from '@modules/promo-codes/promo-codes.module';
import { TrafficSourcesModule } from '@modules/traffic-sources/traffic-sources.module';
import { GiftsModule } from '@modules/gifts/gifts.module';
import { PaymeModule } from '@modules/payment/payme/payme.module';
import { PurchaseModule } from '@modules/purchase/purchase.module';
import { SubscriptionsModule } from '@modules/subscriptions/subscriptions.module';
import { AccessModule } from '@modules/access/access.module';
import { LicensingModule } from '@modules/licensing/licensing.module';
import { ReviewsModule } from '@modules/reviews/reviews.module';
import { HighlightsModule } from '@modules/highlights/highlights.module';
import { LibraryModule } from '@modules/library/library.module';
import { NotificationsModule } from '@modules/notifications/notifications.module';
import { AdminModule } from '@modules/admin/admin.module';
import { SettingsModule } from '@modules/settings/settings.module';
import { AuditModule } from '@modules/audit/audit.module';
import { UploadsModule } from '@modules/uploads/uploads.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validationSchema: envValidationSchema,
      validationOptions: { abortEarly: false },
    }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => buildTypeOrmOptions(config),
    }),

    I18nModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        fallbackLanguage: config.get<string>('app.defaultLanguage') ?? 'uz',
        // Til kodi variantlarini mavjud papkalarga yo'naltirish (uz, uz-Cyrl, ru, en).
        fallbacks: {
          'uz-Cyrl*': 'uz-Cyrl',
          'uz-cyrl*': 'uz-Cyrl',
          'uz*': 'uz',
          'ru*': 'ru',
          'en*': 'en',
        },
        loaderOptions: {
          path: join(__dirname, '/i18n/'),
          // Fayl kuzatuvi faqat dev'da — productionда tarjimalar o'zgarmaydi va
          // watch ortiqcha xato/shovqin beradi (dist/i18n yo'q bo'lsa ham).
          watch: config.get<string>('app.env') !== 'production',
        },
      }),
      // Til faqat aniq belgilanса (?lang= yoki x-lang header) o'zgaradi; aks
      // holda DEFAULT_LANGUAGE (uz). Brauzer Accept-Language'iga ergashmaymiz —
      // mobil ilova foydalanuvchi tanlagan tilni x-lang bilan yuboradi.
      resolvers: [{ use: QueryResolver, options: ['lang'] }, new HeaderResolver(['x-lang'])],
    }),

    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            ttl: (config.get<number>('throttle.ttl') ?? 60) * 1000, // ms
            limit: config.get<number>('throttle.limit') ?? 100,
          },
        ],
      }),
    }),

    TelegramModule,
    RedisModule,
    StorageModule,
    QueueModule,
    UsersModule,
    AuthModule,
    TelegramBotModule,
    SearchModule,
    GamificationModule,
    SocialModule,
    CatalogModule,
    BookRequestsModule,
    DevicesModule,
    ContentModule,
    PaymentModule,
    PurchaseModule,
    SubscriptionsModule,
    PaymeModule,
    PaymentsModule,
    PromoCodesModule,
    TrafficSourcesModule,
    GiftsModule,
    AccessModule,
    LicensingModule,
    ReviewsModule,
    LibraryModule,
    HighlightsModule,
    NotificationsModule,
    AdminModule,
    SettingsModule,
    AuditModule,
    UploadsModule,
  ],
  providers: [
    // Global validation
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
        // Validatsiya xatolarini i18n (uz/uz-Cyrl/ru/en) bilan tarjima qiladi.
        exceptionFactory: i18nValidationExceptionFactory,
      }),
    },
    // Rate limiting — auth tekshiruvidan oldin ishlaydi (IP bo'yicha)
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Global auth — barcha endpoint himoyalangan, @Public() bundan mustasno
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    // Javoblarni yagona formatga o'rash
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    // Global xato ushlovchi
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
