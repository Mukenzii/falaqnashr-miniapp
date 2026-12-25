import { ActivityTracker } from '@modules/analytics/activity-tracker.service';
import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { In, IsNull, LessThan, MoreThan, MoreThanOrEqual, Repository } from 'typeorm';
import { JwtPayload } from '@common/interfaces';
import { RedisService } from '@redis';
import { RefreshToken } from './entities/refresh-token.entity';
import { GRACE_ELIGIBLE_REASONS, RevokeReason } from './revoke-reason.enum';
import { UserLockService } from './user-lock.service';
import { denylistKey, parseExpiryToSeconds, REFRESH_GRACE_SECONDS } from './auth.constants';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/** JwtSignOptions.expiresIn turi (`ms` StringValue | number). */
type ExpiresIn = JwtSignOptions['expiresIn'];

/**
 * JWT access/refresh token'larni generatsiya, saqlash, tekshirish va
 * rotatsiya qiladi. Refresh token'lar DB'da hashlangan holda saqlanadi.
 */
@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    @InjectRepository(RefreshToken)
    private readonly refreshRepo: Repository<RefreshToken>,
    private readonly redis: RedisService,
    private readonly activity: ActivityTracker,
    private readonly userLock: UserLockService,
  ) {}

  /**
   * Access + Refresh juftligini yaratadi va refresh'ni DB'da saqlaydi.
   * Har bir refresh token unikal `jti` ga ega — rotatsiya aynan shu yozuvni
   * topib bekor qiladi.
   */
  async issueTokenPair(payload: JwtPayload): Promise<TokenPair> {
    const jti = randomUUID();

    const accessOptions: JwtSignOptions = {
      secret: this.config.get<string>('jwt.accessSecret'),
      expiresIn: this.config.get<string>('jwt.accessExpiresIn') as ExpiresIn,
    };
    const refreshOptions: JwtSignOptions = {
      secret: this.config.get<string>('jwt.refreshSecret'),
      expiresIn: this.config.get<string>('jwt.refreshExpiresIn') as ExpiresIn,
    };

    const accessToken = await this.jwtService.signAsync(payload, accessOptions);
    const refreshToken = await this.jwtService.signAsync({ ...payload, jti }, refreshOptions);

    await this.persistRefreshToken(payload, refreshToken, jti);
    // Login yoki refresh — ilova shu kuni ochilgan (DAU, B14).
    await this.activity.touch(payload.sub);

    return { accessToken, refreshToken };
  }

  /**
   * Refresh token'ni tekshiradi, **aynan o'sha** sessiyani bekor qiladi va yangi
   * juftlik beradi (token rotation).
   *
   * Bekor qilingan token uchun uch holat:
   *  - `REFRESH_GRACE_SECONDS` ichida rotatsiya qilingan yoki o'sha qurilmadan
   *    qayta kirilgan → yangi juftlik beriladi (tarmoqda javob yo'qolgan yoki
   *    login bilan poygaga tushgan klient chiqib ketmasin; voris bekor qilinmaydi);
   *  - boshqa qurilmada kirilib, qurilma limiti oshgani uchun bekor qilingan
   *    → `SESSION_REPLACED` kodi;
   *  - qolgan hollarda → oddiy 401.
   */
  async rotateTokens(refreshToken: string): Promise<TokenPair> {
    const payload = await this.verifyRefreshToken(refreshToken);
    // Bekor qilingan (grace'dan tashqari) token qulfga yetib bormaydi: aks holda
    // eski token egasi so'rovlar oqimi bilan foydalanuvchi qulfini band qilib,
    // uning login va refresh'ini 503 ga tushirardi.
    //
    // `jti` siz (ustun qo'shilishidan oldingi) tokenlar endi qabul qilinmaydi:
    // ularning 30 kunlik muddati o'tgan, prodda 2026-12-15 holatiga faol
    // bunday sessiya 0 ta. Eski bcrypt yo'li ishonchsiz ham edi (bcrypt 72
    // baytda kesadi — foydalanuvchining istalgan tokeni istalgan qatoriga mos).
    if (!payload.jti) throw new UnauthorizedException('auth.invalid_token');
    await this.assertUsable(payload);
    // Chiqarish (limit oynasi, logout) bilan bir vaqtda ketmasin: aks holda
    // yangi sessiya qatori chiqarishdan keyin yozilib, qurilma qaytib kirardi.
    return this.userLock.run(payload.sub, () => this.rotateLocked(payload));
  }

  /** Qulfdan oldingi arzon tekshiruv: faol yoki grace oynasidagi token. */
  private async assertUsable(payload: JwtPayload): Promise<void> {
    const row = await this.refreshRepo.findOne({
      where: { userId: payload.sub, jti: payload.jti },
      select: { id: true, revokedAt: true, revokedReason: true, expiresAt: true },
    });
    if (!row || row.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('auth.invalid_token');
    }
    if (!row.revokedAt) return;
    const inGrace =
      GRACE_ELIGIBLE_REASONS.includes(row.revokedReason!) &&
      Date.now() - row.revokedAt.getTime() <= REFRESH_GRACE_SECONDS * 1000;
    // Grace'dan tashqari — sababni tushuntiradi (SESSION_REPLACED yoki 401).
    if (!inGrace) await this.assertGraceOrExplain(payload);
  }

  private async rotateLocked(payload: JwtPayload): Promise<TokenPair> {
    // Bloklangan yoki o'chirilgan akkaunt yangi juftlik olmasin. Access
    // denylist'i vaqtinchalik (access muddati), shuning uchun busiz grace
    // yoki tirik qolgan sessiya bilan bloklangan admin ham ishlayverardi.
    if (!(await this.isUserActive(payload.sub))) {
      throw new UnauthorizedException('auth.invalid_token');
    }

    const stored = await this.findStoredByJti(payload.sub, payload.jti!);

    if (!stored) {
      await this.assertGraceOrExplain(payload);
      // Grace oynasi ichida — yangi juftlik beramiz, vorisga tegmaymiz.
      return this.issueTokenPair({
        sub: payload.sub,
        role: payload.role,
        deviceId: payload.deviceId,
      });
    }

    // Eskisini bekor qilamiz (rotation)
    stored.revokedAt = new Date();
    stored.revokedReason = RevokeReason.ROTATED;
    await this.refreshRepo.save(stored);

    return this.issueTokenPair({
      sub: payload.sub,
      role: payload.role,
      deviceId: payload.deviceId,
    });
  }

  /**
   * Faol yozuv topilmaganda sababni aniqlaydi. Grace oynasi ichida bo'lsa —
   * qaytadi (chaqiruvchi yangi juftlik beradi), aks holda mos xato tashlaydi.
   */
  private async assertGraceOrExplain(payload: JwtPayload): Promise<void> {
    const revoked = payload.jti
      ? await this.refreshRepo.findOne({ where: { userId: payload.sub, jti: payload.jti } })
      : null;

    if (revoked?.revokedAt && GRACE_ELIGIBLE_REASONS.includes(revoked.revokedReason!)) {
      const ageMs = Date.now() - revoked.revokedAt.getTime();
      // Rotatsiyadan keyin qurilma chiqarilgan bo'lsa (limit oynasi yoki
      // logout) — grace yo'q: aks holda eski token bilan 60 soniya ichida
      // qaytib kirib, limitni ham, chiqishni ham chetlab o'tardi.
      const killed = await this.killedSince(payload, revoked.revokedAt);
      if (killed) revoked.revokedReason = killed;
      else if (ageMs <= REFRESH_GRACE_SECONDS * 1000 && revoked.expiresAt.getTime() > Date.now()) {
        this.logger.debug(
          `Grace refresh (${payload.sub}, jti=${payload.jti}): ` +
            `${Math.round(ageMs / 1000)}s oldin ${revoked.revokedReason} sababi bilan bekor qilingan`,
        );
        return;
      }
    }

    if (revoked?.revokedReason === RevokeReason.DEVICE_LIMIT) {
      // Klient foydalanuvchiga "boshqa qurilmadan kirildi" deb tushuntira olsin.
      // Diagnostika: bu kod klientda majburiy chiqishga sabab bo'ladi, shuning
      // uchun haqiqatan qancha yuborilayotganini kuzatib turamiz.
      this.logger.warn(
        `SESSION_REPLACED (user=${payload.sub}, device=${payload.deviceId ?? '-'}, jti=${payload.jti})`,
      );
      throw new UnauthorizedException({
        message: 'auth.session_replaced',
        code: 'SESSION_REPLACED',
      });
    }

    throw new UnauthorizedException('auth.invalid_token');
  }

  /**
   * Shu qurilmaning sessiyalari `since` dan keyin `DEVICE_LIMIT` yoki
   * `LOGOUT` bilan o'ldirilganmi — o'sha sababni qaytaradi.
   */
  private async killedSince(payload: JwtPayload, since: Date): Promise<RevokeReason | null> {
    // `deviceId` siz sessiyalarni (admin brauzeri, eski ilova) bir-biridan
    // ajratib bo'lmaydi. Ular uchun faqat `LOGOUT` hisobga olinadi ("hamma
    // joydan chiqish", bloklash) — begona brauzerning limit bilan siqib
    // chiqarilishi bu tokenni o'ldirmasin. Kamchiligi: boshqa brauzer
    // logout qilgan 60 soniyada javobi yo'qolgan refresh qayta kirishni so'raydi.
    const killed = await this.refreshRepo.findOne({
      where: {
        userId: payload.sub,
        deviceId: payload.deviceId ?? IsNull(),
        revokedReason: payload.deviceId
          ? In([RevokeReason.DEVICE_LIMIT, RevokeReason.LOGOUT])
          : RevokeReason.LOGOUT,
        revokedAt: MoreThanOrEqual(since),
      },
      select: { id: true, revokedReason: true },
    });
    return killed?.revokedReason ?? null;
  }

  private async isUserActive(userId: string): Promise<boolean> {
    const rows: unknown[] = await this.refreshRepo.manager.query(
      `SELECT 1 FROM users WHERE id = $1 AND "isActive" = true AND deleted_at IS NULL`,
      [userId],
    );
    return rows.length > 0;
  }

  /** Refresh token'ni JWT sifatida tekshiradi (imzo + muddat). */
  async verifyRefreshToken(refreshToken: string): Promise<JwtPayload> {
    try {
      return await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.config.get<string>('jwt.refreshSecret'),
      });
    } catch {
      throw new UnauthorizedException('auth.invalid_token');
    }
  }

  /**
   * Qurilma limitini ta'minlaydi. Yangi sessiya yaratishdan oldin chaqiriladi:
   *  - Bir xil qurilmadan qayta login bo'lsa, uning eski sessiyasini almashtiradi.
   *  - Faol sessiyalar `maxDevices` dan oshsa, eng eskilarini bekor qiladi
   *    (yangi sessiya uchun joy ochib).
   */
  async enforceDeviceLimit(
    userId: string,
    deviceId: string | undefined,
    maxDevices: number,
  ): Promise<void> {
    // Bir xil qurilma — eski sessiyasini yangisiga almashtiramiz (qaytib hisoblanmaydi).
    // Bu qurilma limiti EMAS: foydalanuvchi o'sha telefonidan qayta kirdi, shuning
    // uchun `RELOGIN` — aks holda uchib kelayotgan refresh `SESSION_REPLACED` olib,
    // klient endigina muvaffaqiyatli bo'lgan login'ni tashlab yuboradi.
    if (deviceId) {
      await this.refreshRepo.update(
        { userId, deviceId, revokedAt: IsNull() },
        { revokedAt: new Date(), revokedReason: RevokeReason.RELOGIN },
      );
    }

    // Faqat haqiqatan faol (bekor qilinmagan va muddati o'tmagan) sessiyalar.
    const active = await this.refreshRepo.find({
      where: { userId, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) },
      order: { createdAt: 'DESC' },
      select: { id: true, deviceId: true },
    });

    // **Qurilma** bo'yicha sanaladi, sessiya qatori bo'yicha emas (B9):
    // grace-refresh bir qurilmada vaqtincha ikkita faol qator qoldiradi va
    // qator bo'yicha sanash begona qurilmani so'ramasdan chiqarardi.
    // `deviceId` siz eski sessiyalar — har biri alohida qurilma.
    const byDevice = new Map<string, string[]>();
    for (const token of active) {
      const key = token.deviceId ?? `session:${token.id}`;
      byDevice.set(key, [...(byDevice.get(key) ?? []), token.id]);
    }

    // Yangi sessiya qo'shilishidan oldin eng yangi (maxDevices - 1) qurilma qoladi.
    const keep = Math.max(maxDevices - 1, 0);
    const revokeIds = [...byDevice.values()].slice(keep).flat();

    if (revokeIds.length) {
      await this.refreshRepo.update(
        { id: In(revokeIds) },
        { revokedAt: new Date(), revokedReason: RevokeReason.DEVICE_LIMIT },
      );
    }
  }

  /** Faol sessiyasi bor qurilmalar (`GET /devices` dagi `signedIn`, B9). */
  async activeDeviceIds(userId: string): Promise<Set<string>> {
    const rows = await this.refreshRepo.find({
      where: { userId, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) },
      select: { deviceId: true },
    });
    return new Set(rows.flatMap((row) => (row.deviceId ? [row.deviceId] : [])));
  }

  /** Logout: foydalanuvchining (ixtiyoriy: qurilmaning) barcha tokenlarini bekor qiladi. */
  async revokeAll(userId: string, deviceId?: string): Promise<void> {
    const where = deviceId ? { userId, deviceId } : { userId };
    // `failOpen`: qulf band bo'lsa ham bekor qilish to'xtamasin — bloklash yoki
    // parol almashtirish allaqachon saqlangan, sessiyalar ham albatta o'lsin.
    await this.userLock.run(
      userId,
      () =>
        this.refreshRepo.update(
          { ...where, revokedAt: IsNull() },
          { revokedAt: new Date(), revokedReason: RevokeReason.LOGOUT },
        ),
      true,
    );
  }

  /**
   * Foydalanuvchini Redis denylist'ga qo'shadi — uning mavjud **access**
   * tokeni darhol kuchsizlanadi (JwtStrategy har so'rovda denylist'ni
   * tekshiradi). TTL = access token muddati (undan keyin token baribir o'lik),
   * shuning uchun kalit avtomatik tozalanadi. Bloklash/parol/o'chirishda
   * `revokeAll` (refresh) bilan birga chaqiriladi.
   */
  async denyUser(userId: string): Promise<void> {
    const ttl = parseExpiryToSeconds(this.config.get<string>('jwt.accessExpiresIn'));
    await this.redis.set(denylistKey(userId), '1', ttl);
  }

  /** Muddati o'tgan token yozuvlarini tozalaydi (keyin BullMQ cron bilan). */
  async pruneExpired(): Promise<void> {
    await this.refreshRepo.delete({ expiresAt: LessThan(new Date()) });
  }

  private async persistRefreshToken(
    payload: JwtPayload,
    refreshToken: string,
    jti: string,
  ): Promise<void> {
    const tokenHash = await bcrypt.hash(refreshToken, 10);
    const expiresAt = this.resolveExpiry(refreshToken);

    await this.refreshRepo.save(
      this.refreshRepo.create({
        userId: payload.sub,
        deviceId: payload.deviceId ?? null,
        jti,
        tokenHash,
        expiresAt,
      }),
    );
  }

  /** `jti` bo'yicha amal qiluvchi sessiyani topadi (asosiy yo'l). */
  private async findStoredByJti(userId: string, jti: string): Promise<RefreshToken | null> {
    return this.refreshRepo.findOne({
      where: { userId, jti, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) },
    });
  }

  private resolveExpiry(token: string): Date {
    const decoded = this.jwtService.decode(token) as { exp?: number } | null;
    if (decoded?.exp) {
      return new Date(decoded.exp * 1000);
    }
    // Fallback: 30 kun
    return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  }
}
