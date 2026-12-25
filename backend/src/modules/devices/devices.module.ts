import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '@modules/auth/auth.module';
import { Device } from './device.entity';
import { DevicesService } from './devices.service';
import { DevicesController } from './devices.controller';

/**
 * Qurilma ro'yxati moduli (TZ: device registration). Envelope-shifrlash va
 * push uchun zarur metadata (publicKey, fcmToken) shu yerda boshqariladi.
 * AuthModule — qurilma o'chirilganda sessiyani bekor qilish uchun (TokenService).
 */
@Module({
  imports: [TypeOrmModule.forFeature([Device]), AuthModule],
  controllers: [DevicesController],
  providers: [DevicesService],
  exports: [DevicesService],
})
export class DevicesModule {}
