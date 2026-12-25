import { AnalyticsModule } from '@modules/analytics/analytics.module';
import { DeviceLimitService } from './device-limit.service';
import { Module, OnModuleInit } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { UsersModule } from '@modules/users/users.module';
import { Device } from '@modules/devices/device.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';
import { UserLockService } from './user-lock.service';
import { OtpService } from './otp.service';
import { SocialAuthService } from './social/social-auth.service';
import { SMS_BALANCE_PROVIDER, SMS_PROVIDER } from './sms/sms.provider';
import { EskizSmsService } from './sms/eskiz-sms.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { RefreshToken } from './entities/refresh-token.entity';
import {
  SMS_BALANCE_JOB,
  SMS_BALANCE_PATTERN,
  SMS_BALANCE_TZ,
  SMS_QUEUE,
} from './sms/sms.constants';
import { SmsBalanceService } from './sms/sms-balance.service';
import { SmsProcessor } from './sms/sms.processor';

@Module({
  imports: [
    TypeOrmModule.forFeature([RefreshToken, Device]),
    AnalyticsModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({}),
    BullModule.registerQueue({ name: SMS_QUEUE }),
    UsersModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenService,
    DeviceLimitService,
    UserLockService,
    OtpService,
    SocialAuthService,
    JwtStrategy,
    // SMS yagona provayder — Eskiz.uz. Creds productionda majburiy (env.validation).
    // Yuborish va balans bitta instansda: Redis'dagi token keshi baham
    // ko'riladi, ya'ni balans nazorati qo'shimcha login qilmaydi.
    EskizSmsService,
    { provide: SMS_PROVIDER, useExisting: EskizSmsService },
    { provide: SMS_BALANCE_PROVIDER, useExisting: EskizSmsService },
    SmsBalanceService,
    SmsProcessor,
  ],
  exports: [AuthService, TokenService],
})
export class AuthModule implements OnModuleInit {
  constructor(
    @InjectQueue(SMS_QUEUE)
    private readonly queue: Queue,
  ) {}

  /**
   * Balans nazoratini ro'yxatga oladi (`upsertJobScheduler` idempotent —
   * deploy ishni ikkilantirmaydi).
   */
  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      SMS_BALANCE_JOB,
      { pattern: SMS_BALANCE_PATTERN, tz: SMS_BALANCE_TZ },
      {
        name: SMS_BALANCE_JOB,
        // Qayta urinish orasida tanaffus bor: navbat `concurrency: 1` bilan
        // ishlaydi, ya'ni ketma-ket urinishlar OTP yuborishni kutdirardi.
        opts: {
          attempts: 2,
          backoff: { type: 'fixed', delay: 60_000 },
          removeOnComplete: true,
          removeOnFail: 20,
        },
      },
    );
  }
}
