import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { TokenService } from '@modules/auth/token.service';
import { Device } from './device.entity';
import { DevicePlatform } from './device-platform.enum';
import { RegisterDeviceDto } from './dto/register-device.dto';

/** Tashqariga qaytariladigan qurilma ko'rinishi (maxfiy fcmToken yashiriladi). */
export interface DeviceView {
  id: string;
  deviceId: string;
  platform: DevicePlatform | null;
  hasPublicKey: boolean;
  lastSeenAt: Date | null;
  model: string | null;
  /** So'rov yuborayotgan qurilma (B9). */
  current: boolean;
  /** Faol sessiyasi bor — qurilma limitiga sanaladi (B9). */
  signedIn: boolean;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class DevicesService {
  constructor(
    @InjectRepository(Device)
    private readonly repo: Repository<Device>,
    private readonly tokenService: TokenService,
  ) {}

  /** Qurilmani ro'yxatga oladi yoki mavjudini yangilaydi (userId+deviceId bo'yicha). */
  async register(userId: string, dto: RegisterDeviceDto): Promise<DeviceView> {
    let device = await this.repo.findOne({
      where: { userId, deviceId: dto.deviceId },
    });
    if (!device) {
      device = this.repo.create({ userId, deviceId: dto.deviceId });
    }
    if (dto.publicKey !== undefined) device.publicKey = dto.publicKey;
    if (dto.platform !== undefined) device.platform = dto.platform;
    if (dto.fcmToken !== undefined) device.fcmToken = dto.fcmToken;
    if (dto.model !== undefined) device.model = dto.model;
    device.lastSeenAt = new Date();

    const saved = await this.repo.save(device);

    // FCM token bir xil bo'lgan boshqa barcha qurilma yozuvlaridan tokenni tozalaymiz (token ownership transfer).
    if (dto.fcmToken) {
      await this.repo.update({ fcmToken: dto.fcmToken, id: Not(saved.id) }, { fcmToken: null });
    }

    return this.toView(saved, { current: true, signedIn: true });
  }

  /**
   * Foydalanuvchining qurilmalari. `signedIn` — faol sessiyasi bor
   * (limitga sanaladi), `current` — so'rov yuborayotgan qurilma.
   */
  async list(userId: string, currentDeviceId?: string): Promise<DeviceView[]> {
    const [devices, active] = await Promise.all([
      this.repo.find({ where: { userId }, order: { lastSeenAt: 'DESC' } }),
      this.tokenService.activeDeviceIds(userId),
    ]);
    return devices.map((device) =>
      this.toView(device, {
        current: !!currentDeviceId && device.deviceId === currentDeviceId,
        signedIn: active.has(device.deviceId),
      }),
    );
  }

  /** Qurilma(lar)ning fcmToken'ini tozalaydi (masalan, logout bo'lganda). */
  async clearFcmToken(userId: string, deviceId?: string): Promise<void> {
    if (deviceId) {
      await this.repo.update({ userId, deviceId }, { fcmToken: null });
    } else {
      await this.repo.update({ userId }, { fcmToken: null });
    }
  }

  /**
   * Qurilmani o'chiradi (faqat o'ziniki, hard-delete) va o'sha qurilmaning
   * sessiyasini (refresh tokenlarini) bekor qiladi — qurilma tizimdan chiqadi.
   */
  async remove(userId: string, id: string): Promise<void> {
    const device = await this.repo.findOne({ where: { id, userId } });
    if (!device) {
      throw new NotFoundException('device.not_found');
    }
    await this.repo.delete({ id });
    await this.tokenService.revokeAll(userId, device.deviceId);
  }

  private toView(device: Device, state: { current: boolean; signedIn: boolean }): DeviceView {
    return {
      id: device.id,
      deviceId: device.deviceId,
      platform: device.platform,
      hasPublicKey: !!device.publicKey,
      lastSeenAt: device.lastSeenAt,
      model: device.model,
      ...state,
      createdAt: device.createdAt,
      updatedAt: device.updatedAt,
    };
  }
}
