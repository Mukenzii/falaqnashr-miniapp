import { DeviceLimitMode, DeviceLimitService } from './device-limit.service';
import {
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { Role } from '@common/enums';
import { normalizeSourceCode } from '@modules/traffic-sources/traffic-source.rules';
import { CONTENT_LOCALES, ContentLocale, currentLang } from '@common/localization';
import { RedisService } from '@redis';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Device } from '@modules/devices/device.entity';
import { User } from '@modules/users/entities/user.entity';
import { LinkableProvider, UsersService } from '@modules/users/users.service';
import { TokenPair, TokenService } from './token.service';
import { OtpService } from './otp.service';
import { SocialAuthService } from './social/social-auth.service';
import { SMS_QUEUE, SEND_SMS_JOB, SendSmsJobData } from './sms/sms.constants';

export interface AuthResult {
  user: {
    id: string;
    fullName: string | null;
    phone: string | null;
    role: User['role'];
  };
  tokens: TokenPair;
  /**
   * Foydalanuvchi aynan shu so'rovda yaratildimi (Meta reklama eventi uchun).
   * Faqat telefon/Google/Apple kirishida `true` bo'lishi mumkin.
   */
  isNewUser: boolean;
}

export interface OtpRequestResult {
  phone: string;
  /** Kod amal qilish muddati (sekund). */
  expiresIn: number;
  /** Demo rejimda kod shu yerda qaytariladi (productionda bo'lmaydi). */
  code?: string;
}

/**
 * Autentifikatsiya oqimini boshqaradi: telefon OTP, Google/Apple kirish,
 * token yangilash va logout. Token berish `issueTokensFor` orqali markazlashgan.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly otpTtl: number;
  private readonly demo: boolean;
  private readonly maxDevices: number;

  constructor(
    private readonly tokenService: TokenService,
    private readonly usersService: UsersService,
    private readonly otpService: OtpService,
    private readonly socialAuth: SocialAuthService,
    private readonly redis: RedisService,
    @InjectQueue(SMS_QUEUE) private readonly smsQueue: Queue<SendSmsJobData>,
    private readonly config: ConfigService,
    @InjectRepository(Device) private readonly deviceRepo: Repository<Device>,
    private readonly deviceLimit: DeviceLimitService,
  ) {
    this.otpTtl = config.get<number>('otp.ttl') ?? 300;
    this.demo = config.get<boolean>('otp.demo') ?? false;
    this.maxDevices = config.get<number>('auth.maxDevices') ?? 2;
  }

  /**
   * Telefon raqamga tasdiqlash kodi (OTP) yuboradi. Ro'yxatdan o'tishda
   * berilgan ism kod bilan bir xil muddatga Redis'da saqlanadi va tasdiqlangach
   * yangi akkauntga yoziladi (OTP ekranida ismni qayta so'rashga hojat yo'q).
   */
  async requestOtp(phone: string, fullName?: string, source?: string): Promise<OtpRequestResult> {
    // Login (ism yuborilmagan) — akkaunt mavjud bo'lishi shart. Bo'lmasa
    // bekorga SMS yubormaymiz, darrov 404 qaytaramiz. Ism yuborilsa — signup.
    if (!fullName) {
      const existing = await this.usersService.findByPhone(phone);
      if (!existing) {
        throw new NotFoundException('auth.not_registered');
      }
      // Eski ro'yxatdan o'tish jarayonidan qolib ketgan ism va manbani tozalaymiz
      await this.redis.del(this.nameKey(phone));
      await this.redis.del(this.sourceKey(phone));
    } else {
      const existing = await this.usersService.findByPhone(phone);
      if (existing) {
        throw new ConflictException('auth.already_registered');
      }
    }

    const code = await this.otpService.issue(phone);

    if (fullName) {
      await this.redis.set(this.nameKey(phone), fullName, this.otpTtl);

      // Manba ismning yonida turadi: ikkisi ham faqat ro'yxatdan
      // o'tishga tegishli va OTP bilan bir xil muddat yashaydi.
      // Noto'g'ri qiymat shu yerda tashlanadi — bazaga faqat tozasi
      // tushadi (`normalizeSourceCode`).
      //
      // Manba yo'q bo'lsa eski kalit **o'chiriladi**: aks holda boshqa
      // birov shu raqamga oldinroq so'rov yuborib qo'ygan manba
      // haqiqiy ro'yxatdan o'tishga yopishib qolardi.
      const sourceCode = normalizeSourceCode(source);
      if (sourceCode) {
        await this.redis.set(this.sourceKey(phone), sourceCode, this.otpTtl);
      } else {
        await this.redis.del(this.sourceKey(phone));
      }
    }

    // Review (test) akkauntiga real SMS yubormaymiz — kod allaqachon fixed.
    if (!this.otpService.isTestPhone(phone)) {
      const message = `falaq nashr ilovasidan ro'yxatdan o'tish uchun tasdiqlash kodingiz: ${code}`;
      await this.smsQueue.add(
        SEND_SMS_JOB,
        { phone, message },
        {
          removeOnComplete: true,
          removeOnFail: 100,
          // OTP 5 daqiqa yashaydi (OTP_TTL=300), shuning uchun qayta urinish
          // oynasi ham shu ichida: 20s + 40s + 80s ≈ 2.3 daqiqa. Avval 2s/4s
          // edi — provayder bir necha daqiqaga yotsa kod butunlay yo'qolardi.
          attempts: 4,
          backoff: { type: 'exponential', delay: 20000 },
        },
      );
    }

    return {
      phone,
      expiresIn: this.otpTtl,
      ...(this.demo ? { code } : {}),
    };
  }

  /** OTP'ni tekshiradi, foydalanuvchini topadi/yaratadi va token beradi. */
  async verifyOtp(
    phone: string,
    code: string,
    deviceId?: string,
    onDeviceLimit?: DeviceLimitMode,
  ): Promise<AuthResult> {
    await this.otpService.verify(phone, code);

    const pendingName = await this.redis.get(this.nameKey(phone));
    const pendingSource = await this.redis.get(this.sourceKey(phone));
    const { user, isNew } = await this.usersService.loginOrRegisterByPhone(
      phone,
      pendingName ?? undefined,
      pendingSource ?? undefined,
    );
    await this.redis.del(this.nameKey(phone));
    await this.redis.del(this.sourceKey(phone));

    return this.issueTokensFor(user, deviceId, onDeviceLimit, isNew);
  }

  /** Google ID token orqali kirish/ro'yxatdan o'tish. */
  async loginWithGoogle(
    idToken: string,
    deviceId?: string,
    source?: string,
    onDeviceLimit?: DeviceLimitMode,
  ): Promise<AuthResult> {
    const profile = await this.socialAuth.verifyGoogle(idToken);
    const { user, isNew } = await this.usersService.findOrCreateBySocial(
      profile,
      normalizeSourceCode(source) ?? undefined,
    );
    return this.issueTokensFor(user, deviceId, onDeviceLimit, isNew);
  }

  /**
   * Sign in or sign up with Telegram Mini App `initData`.
   *
   * `createIfMissing: false` creates no account for an unlinked Telegram
   * account (`404 TELEGRAM_NOT_LINKED`). The Mini App then signs the existing
   * user in with phone OTP and links through `linkWithTelegram`; otherwise
   * their purchases would be hidden behind a new, empty account.
   */
  async loginWithTelegram(
    initData: string,
    deviceId?: string,
    source?: string,
    onDeviceLimit?: DeviceLimitMode,
    createIfMissing = true,
  ): Promise<AuthResult> {
    const profile = this.socialAuth.verifyTelegram(initData);

    if (createIfMissing) {
      const { user, isNew } = await this.usersService.findOrCreateBySocial(
        profile,
        normalizeSourceCode(source) ?? undefined,
      );
      return this.issueTokensFor(user, deviceId, onDeviceLimit, isNew);
    }

    const user = await this.usersService.findBySocial(profile);
    if (!user) {
      throw new NotFoundException({
        statusCode: 404,
        code: 'TELEGRAM_NOT_LINKED',
        message: 'auth.telegram_not_linked',
      });
    }
    return this.issueTokensFor(user, deviceId, onDeviceLimit);
  }

  /**
   * Admin panel kirishi: email + parol. Faqat ADMIN/SUPER_ADMIN va faol
   * akkauntlar. Xato sabablari ajratilmaydi (enumeration himoyasi) — har doim
   * `auth.invalid_credentials`.
   */
  async loginAdmin(email: string, password: string, deviceId?: string): Promise<AuthResult> {
    const user = await this.usersService.findByEmailWithPassword(email);
    const isAdmin = user?.role === Role.ADMIN || user?.role === Role.SUPER_ADMIN;
    if (!user || !isAdmin || !user.isActive || !user.passwordHash) {
      throw new UnauthorizedException('auth.invalid_credentials');
    }
    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      throw new UnauthorizedException('auth.invalid_credentials');
    }
    return this.issueTokensFor(user, deviceId);
  }

  /** Apple identity token orqali kirish/ro'yxatdan o'tish. */
  async loginWithApple(
    identityToken: string,
    fullName?: string,
    deviceId?: string,
    source?: string,
    onDeviceLimit?: DeviceLimitMode,
  ): Promise<AuthResult> {
    const profile = await this.socialAuth.verifyApple(identityToken, fullName);
    const { user, isNew } = await this.usersService.findOrCreateBySocial(
      profile,
      normalizeSourceCode(source) ?? undefined,
    );
    return this.issueTokensFor(user, deviceId, onDeviceLimit, isNew);
  }

  /**
   * Tasdiqlangan foydalanuvchi uchun access/refresh juftligini beradi.
   * Qurilma soni `MAX_DEVICES_PER_ACCOUNT` bilan cheklanadi: limit oshsa,
   * eng eski sessiyalar bekor qilinadi (ular refresh qila olmaydi, access
   * muddati tugagach chiqadi).
   *
   * `ASK` (v2 ilova, B9): limit to'lgan bo'lsa hech narsa bekor qilinmaydi,
   * `409 DEVICE_LIMIT` qaytadi — foydalanuvchi qurilmani o'zi tanlaydi.
   * `deviceId` siz `ASK` ma'nosiz (qaysi qurilma ekanini bilmaymiz) —
   * eski xatti-harakat.
   *
   * `isNewUser` — chaqiruvchi foydalanuvchini shu so'rovda yaratgan bo'lsa.
   * `device-limit/resolve` da doim `false`: yangi akkauntning boshqa
   * qurilmasi yo'q, demak u `409 DEVICE_LIMIT` ga tushmaydi.
   */
  async issueTokensFor(
    user: User,
    deviceId?: string,
    onDeviceLimit: DeviceLimitMode = DeviceLimitMode.REPLACE_OLDEST,
    isNewUser = false,
  ): Promise<AuthResult> {
    const tokens = await this.deviceLimit.withUserLock(user.id, async () => {
      if (onDeviceLimit === DeviceLimitMode.ASK && deviceId) {
        await this.deviceLimit.assertWithinLimit(user.id, deviceId, this.maxDevices);
      }
      await this.tokenService.enforceDeviceLimit(user.id, deviceId, this.maxDevices);
      return this.tokenService.issueTokenPair({ sub: user.id, role: user.role, deviceId });
    });

    // Login'da x-lang'ni afzal til sifatida saqlaymiz (push uchun).
    const lang = currentLang();
    if (lang && CONTENT_LOCALES.includes(lang as ContentLocale) && user.language !== lang) {
      user.language = lang as ContentLocale;
      await this.usersService.updateLanguage(user.id, user.language);
    }

    return {
      user: {
        id: user.id,
        fullName: user.fullName,
        phone: user.phone,
        role: user.role,
      },
      tokens,
      isNewUser,
    };
  }

  /**
   * `409 DEVICE_LIMIT` dan keyin (B9): tanlangan qurilmalar chiqariladi va
   * login yakunlanadi. Yetarlicha qurilma tanlanmagan bo'lsa (yoki shu
   * orada boshqa qurilmadan kirilgan bo'lsa) — yangi chipta bilan yana
   * `409`. Chipta bir martalik, foydalanuvchi qayta tekshiriladi (shu
   * 5 daqiqada bloklangan bo'lishi mumkin).
   */
  async resolveDeviceLimit(ticket: string, signOutSessionIds: string[]): Promise<AuthResult> {
    const { userId, deviceId } = await this.deviceLimit.consumeTicket(ticket);
    const user = await this.usersService.findActiveById(userId);
    if (!user) {
      throw new UnauthorizedException('auth.device_limit_ticket_invalid');
    }
    // Refresh bilan bir vaqtda ketmasin (`UserLockService`).
    await this.deviceLimit.withUserLock(userId, () =>
      this.deviceLimit.signOut(userId, signOutSessionIds),
    );
    return this.issueTokensFor(user, deviceId, DeviceLimitMode.ASK);
  }

  /** Refresh token orqali yangi juftlik (rotation bilan). */
  refresh(refreshToken: string): Promise<TokenPair> {
    return this.tokenService.rotateTokens(refreshToken);
  }

  /** Foydalanuvchini (ixtiyoriy: faqat bitta qurilmani) tizimdan chiqaradi va FCM tokenni tozalaydi. */
  async logout(userId: string, deviceId?: string): Promise<void> {
    await this.tokenService.revokeAll(userId, deviceId);
    if (deviceId) {
      await this.deviceRepo.update({ userId, deviceId }, { fcmToken: null });
    } else {
      await this.deviceRepo.update({ userId }, { fcmToken: null });
    }
  }

  /**
   * Akkauntni o'chiradi: soft-delete (tarix saqlanadi) + barcha sessiyalar bekor
   * (refresh revokeAll + access denylist). Telefon/email qayta ishlatiladi
   * (unikal indeks `deleted_at IS NULL` bilan).
   */
  async deleteAccount(userId: string): Promise<void> {
    await this.usersService.softDeleteAccount(userId);
    await this.tokenService.revokeAll(userId);
    await this.tokenService.denyUser(userId);
  }

  async linkWithGoogle(userId: string, idToken: string): Promise<void> {
    const profile = await this.socialAuth.verifyGoogle(idToken);
    await this.usersService.linkSocialAccount(userId, profile);
  }

  async linkWithApple(userId: string, identityToken: string, fullName?: string): Promise<void> {
    const profile = await this.socialAuth.verifyApple(identityToken, fullName);
    await this.usersService.linkSocialAccount(userId, profile);
  }

  async linkWithTelegram(userId: string, initData: string): Promise<void> {
    const profile = this.socialAuth.verifyTelegram(initData);
    await this.usersService.linkSocialAccount(userId, profile);
  }

  async requestPhoneLinkOtp(userId: string, phone: string): Promise<OtpRequestResult> {
    const user = await this.usersService.findById(userId);
    const normalize = (p: string) => p.replace(/\D/g, '');

    if (user.phone && normalize(user.phone) === normalize(phone)) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'PHONE_SAME_AS_CURRENT',
        message: "Bu raqam allaqachon akkauntingizga bog'langan",
      });
    }

    const existing = await this.usersService.findByPhone(phone);
    if (existing && existing.id !== userId) {
      throw new ConflictException({
        statusCode: 409,
        code: 'PHONE_ALREADY_LINKED',
        message: "Bu raqam boshqa akkauntga bog'langan",
      });
    }

    const code = await this.otpService.issue(phone);
    if (!this.otpService.isTestPhone(phone)) {
      const message = `falaq nashr ilovasidan ro'yxatdan o'tish uchun tasdiqlash kodingiz: ${code}`;
      await this.smsQueue.add(
        SEND_SMS_JOB,
        { phone, message },
        {
          removeOnComplete: true,
          removeOnFail: 100,
          // OTP 5 daqiqa yashaydi (OTP_TTL=300), shuning uchun qayta urinish
          // oynasi ham shu ichida: 20s + 40s + 80s ≈ 2.3 daqiqa. Avval 2s/4s
          // edi — provayder bir necha daqiqaga yotsa kod butunlay yo'qolardi.
          attempts: 4,
          backoff: { type: 'exponential', delay: 20000 },
        },
      );
    }

    return {
      phone,
      expiresIn: this.otpTtl,
      ...(this.demo ? { code } : {}),
    };
  }

  async verifyPhoneLinkOtp(userId: string, phone: string, code: string): Promise<void> {
    await this.otpService.verify(phone, code);
    await this.usersService.linkPhone(userId, phone);
  }

  async unlinkAccount(userId: string, provider: LinkableProvider): Promise<void> {
    await this.usersService.unlinkAccount(userId, provider);
  }

  /** Ro'yxatdan o'tishda kiritilgan ismni vaqtincha saqlash kaliti. */
  private nameKey(phone: string): string {
    return `reg:name:${phone}`;
  }

  /** Ro'yxatdan o'tish manbasi (kampaniya kodi) uchun kalit. */
  private sourceKey(phone: string): string {
    return `reg:source:${phone}`;
  }
}
