import { createHash, randomBytes } from 'crypto';
import { ConflictException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, MoreThan, Repository } from 'typeorm';
import { RedisService } from '@redis';
import { Device } from '@modules/devices/device.entity';
import { DevicePlatform } from '@modules/devices/device-platform.enum';
import { RefreshToken } from './entities/refresh-token.entity';
import { RevokeReason } from './revoke-reason.enum';
import { UserLockService } from './user-lock.service';

/**
 * Qurilma limiti oshganda login nima qiladi (B9, taqdimot 3.3).
 *
 * - `REPLACE_OLDEST` — v1 xatti-harakati: eng eski sessiya jimgina
 *   chiqariladi. Maydon yuborilmasa shu — eski ilovalar o'zgarmaydi.
 * - `ASK` — v2 ilovasi: `409 DEVICE_LIMIT` va qurilmalar ro'yxati,
 *   foydalanuvchi qaysi qurilmani chiqarishni o'zi tanlaydi.
 */
export enum DeviceLimitMode {
  REPLACE_OLDEST = 'REPLACE_OLDEST',
  ASK = 'ASK',
}

/** "Qurilmalar soni to'ldi" ekranidagi bitta qurilma. */
export interface SignedInDevice {
  /** `POST /auth/device-limit/resolve` ga shu qiymat yuboriladi. */
  sessionId: string;
  deviceId: string | null;
  platform: DevicePlatform | null;
  model: string | null;
  lastSeenAt: Date | null;
  signedInAt: Date;
}

interface DeviceLimitTicket {
  userId: string;
  deviceId: string;
}

/**
 * Tanlov oynasi. OTP bir martalik — foydalanuvchi qurilma tanlaguncha
 * kodni qayta so'ratmaslik uchun login natijasi shu muddat "ushlab"
 * turiladi.
 */
export const DEVICE_LIMIT_TICKET_TTL = 300;

const ticketKey = (ticket: string) =>
  `auth:device-limit:${createHash('sha256').update(ticket).digest('hex')}`;

@Injectable()
export class DeviceLimitService {
  private readonly logger = new Logger(DeviceLimitService.name);

  constructor(
    @InjectRepository(RefreshToken)
    private readonly refreshRepo: Repository<RefreshToken>,
    @InjectRepository(Device)
    private readonly deviceRepo: Repository<Device>,
    private readonly redis: RedisService,
    private readonly userLock: UserLockService,
  ) {}

  /**
   * `ASK` rejimida: shu qurilmadan tashqari faol qurilmalar limitga
   * yetgan bo'lsa `409 DEVICE_LIMIT` tashlaydi va **hech narsani bekor
   * qilmaydi** — foydalanuvchi oynani yopsa, boshqa qurilmalari ham,
   * shu qurilmadagi eski sessiyasi ham joyida qoladi.
   */
  /**
   * Bitta foydalanuvchining loginlarini navbatga qo'yadi: tekshiruv,
   * eskisini chiqarish va token berish orasida boshqa login kirib, limitni
   * chetlab o'tmasin (ikkalasi ham "1 qurilma bor" deb ko'rardi).
   *
   * Qulf `UserLockService` da — refresh va chiqarish ham shu navbatdan
   * o'tadi.
   */
  withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    return this.userLock.run(userId, fn);
  }

  async assertWithinLimit(userId: string, deviceId: string, maxDevices: number): Promise<void> {
    const others = await this.otherDevices(userId, deviceId);
    if (others.length < maxDevices) return;

    const ticket = randomBytes(32).toString('base64url');
    const payload: DeviceLimitTicket = { userId, deviceId };
    await this.redis.set(ticketKey(ticket), JSON.stringify(payload), DEVICE_LIMIT_TICKET_TTL);

    throw new ConflictException({
      message: 'auth.device_limit',
      code: 'DEVICE_LIMIT',
      details: {
        maxDevices,
        ticket,
        ticketExpiresIn: DEVICE_LIMIT_TICKET_TTL,
        devices: others,
      },
    });
  }

  /**
   * Chiptani **bir martalik** oladi (`GET` + `DEL` bitta `MULTI` da):
   * ikkita parallel so'rov bitta chipta bilan ikki juft token ololmaydi.
   */
  async consumeTicket(ticket: string): Promise<DeviceLimitTicket> {
    const key = ticketKey(ticket);
    const result = await this.redis.client.multi().get(key).del(key).exec();
    const raw = result?.[0]?.[1];
    if (typeof raw !== 'string') {
      throw new UnauthorizedException('auth.device_limit_ticket_invalid');
    }
    return JSON.parse(raw) as DeviceLimitTicket;
  }

  /**
   * Tanlangan qurilmalarni chiqaradi. Faqat **o'sha foydalanuvchining**
   * sessiyalari (`userId` sharti) — begona `sessionId` jimgina e'tiborsiz.
   *
   * Qurilma bo'yicha bekor qilinadi, sessiya qatori bo'yicha emas: chipta
   * berilgandan keyin o'sha qurilma tokenini yangilagan bo'lishi mumkin
   * (rotatsiya yangi qator yaratadi, `deviceId` esa o'zgarmaydi).
   * Sabab `DEVICE_LIMIT` — chiqarilgan qurilma `SESSION_REPLACED` oladi
   * va "boshqa qurilmadan kirildi" deb ko'rsatadi.
   */
  async signOut(userId: string, sessionIds: string[]): Promise<number> {
    const rows = await this.refreshRepo.find({
      where: { id: In(sessionIds), userId },
      select: { id: true, deviceId: true },
    });
    const deviceIds = [...new Set(rows.flatMap((row) => (row.deviceId ? [row.deviceId] : [])))];
    const bareIds = rows.filter((row) => !row.deviceId).map((row) => row.id);
    const revoke = { revokedAt: new Date(), revokedReason: RevokeReason.DEVICE_LIMIT };

    let affected = 0;
    if (deviceIds.length) {
      const result = await this.refreshRepo.update(
        { userId, deviceId: In(deviceIds), revokedAt: IsNull() },
        revoke,
      );
      affected += result.affected ?? 0;
    }
    if (bareIds.length) {
      const result = await this.refreshRepo.update(
        { userId, id: In(bareIds), revokedAt: IsNull() },
        revoke,
      );
      affected += result.affected ?? 0;
    }
    // Chiqarilgan qurilmaga push ham kelmasin (`logout` dagidek).
    if (deviceIds.length) {
      await this.deviceRepo.update({ userId, deviceId: In(deviceIds) }, { fcmToken: null });
    }
    this.logger.log(`Qurilma limiti: ${userId} ${affected} ta sessiyani o'zi chiqardi`);
    return affected;
  }

  /**
   * Shu qurilmadan tashqari faol qurilmalar — har qurilmadan bittasi
   * (eng yangi sessiyasi). `deviceId` siz eski sessiyalar alohida sanaladi.
   */
  private async otherDevices(userId: string, deviceId: string): Promise<SignedInDevice[]> {
    const sessions = await this.refreshRepo.find({
      where: { userId, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) },
      order: { createdAt: 'DESC' },
      select: { id: true, deviceId: true, createdAt: true },
    });

    const seen = new Set<string>();
    const others = sessions.filter((session) => {
      if (session.deviceId === deviceId) return false;
      if (!session.deviceId) return true;
      if (seen.has(session.deviceId)) return false;
      seen.add(session.deviceId);
      return true;
    });

    const deviceIds = [...seen];
    const devices = deviceIds.length
      ? await this.deviceRepo.find({ where: { userId, deviceId: In(deviceIds) } })
      : [];
    const byDeviceId = new Map(devices.map((device) => [device.deviceId, device]));

    return others.map((session) => {
      const device = session.deviceId ? byDeviceId.get(session.deviceId) : undefined;
      return {
        sessionId: session.id,
        deviceId: session.deviceId,
        platform: device?.platform ?? null,
        model: device?.model ?? null,
        lastSeenAt: device?.lastSeenAt ?? null,
        signedInAt: session.createdAt,
      };
    });
  }
}
