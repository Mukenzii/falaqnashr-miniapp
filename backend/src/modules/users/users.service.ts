import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseService } from '@common/services';
import { AuthProvider, Role } from '@common/enums';
import { ContentLocale } from '@common/localization';
import { StorageService } from '@storage';
import { RegionsService } from '@modules/settings/regions.service';
import {
  LeaderboardVisibility,
  UserGamification,
} from '@modules/gamification/user-gamification.entity';
import { User } from './entities/user.entity';

/** Sign-in methods that can be unlinked from an account (`DELETE /auth/link/:provider`). */
export type LinkableProvider = 'GOOGLE' | 'APPLE' | 'TELEGRAM' | 'PHONE';

type SocialProvider = Exclude<AuthProvider, AuthProvider.PHONE>;

const SOCIAL_ID_COLUMN: Record<SocialProvider, 'googleId' | 'appleId' | 'telegramId'> = {
  [AuthProvider.GOOGLE]: 'googleId',
  [AuthProvider.APPLE]: 'appleId',
  [AuthProvider.TELEGRAM]: 'telegramId',
};

const SOCIAL_LABEL: Record<SocialProvider, string> = {
  [AuthProvider.GOOGLE]: 'Google',
  [AuthProvider.APPLE]: 'Apple',
  [AuthProvider.TELEGRAM]: 'Telegram',
};

/** The `User` column that stores the provider id. Phone never reaches here. */
function socialIdColumn(provider: AuthProvider): 'googleId' | 'appleId' | 'telegramId' {
  if (provider === AuthProvider.PHONE) {
    throw new Error('PHONE is not a social provider');
  }
  return SOCIAL_ID_COLUMN[provider];
}

export interface SocialProfile {
  provider: AuthProvider;
  providerId: string;
  email?: string | null;
  fullName?: string | null;
}

/**
 * Kirish/ro'yxatdan o'tish natijasi. `isNew` — foydalanuvchi aynan shu
 * chaqiruvda yaratildi (Meta "Complete Registration" eventi uchun).
 */
export interface LoginUser {
  user: User;
  isNew: boolean;
}

@Injectable()
export class UsersService extends BaseService<User> {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(UserGamification)
    private readonly gamification: Repository<UserGamification>,
    private readonly storage: StorageService,
    private readonly regions: RegionsService,
  ) {
    super(usersRepository, 'user');
  }

  /**
   * Profilga viloyat nomini qo'shadi (Qaror Q6).
   *
   * Nom **saqlanmaydi**, har javobda joriy ro'yxatdan olinadi:
   * sozlamada imlo tuzatilsa profil darhol yangisini ko'rsatishi
   * kerak. Snapshot faqat yetkazib berish yozuvida bo'ladi — u
   * chop etilgan yorliqqa bog'liq.
   */
  async withRegion<T extends { regionCode: string | null }>(
    user: T,
  ): Promise<T & { regionName: string | null }> {
    const region = await this.regions.find(user.regionCode);
    return { ...user, regionName: region ? this.regions.snapshotName(region) : null };
  }

  /**
   * Profil maydonlarini saqlaydi.
   *
   * `regionCode` **ro'yxatga qarab tekshiriladi** (Qaror Q6):
   * noma'lum yoki ro'yxatdan chiqarilgan kod `400` beradi. Aks
   * holda profilga hech qayerda ko'rsatib bo'lmaydigan kod yozilib,
   * reytingda viloyat jimgina yo'qolardi.
   *
   * Faqat **kod** saqlanadi: nom sozlamada o'zgarishi mumkin va
   * profil har safar joriy nomni ko'rsatishi kerak.
   */
  async updateProfile(userId: string, profile: Partial<User>): Promise<User> {
    if (profile.regionCode !== undefined && profile.regionCode !== null) {
      const region = await this.regions.findSelectable(profile.regionCode);
      if (!region) throw new BadRequestException('auth.unknown_region');
    }
    return this.update(userId, profile);
  }

  /**
   * Reytingdagi ko'rinishni saqlaydi (§3.14).
   *
   * Qiymat `user_gamification` da, lekin yozuv shu yerda:
   * `GamificationModule` → `AccessModule` → `UsersModule`
   * zanjiri bor, ya'ni teskari import aylanma bog'liqlik
   * yasardi. Upsert `bumpTotal` naqshi bilan bir xil —
   * gamifikatsiya qatori hali bo'lmasligi mumkin.
   */
  async setLeaderboardVisibility(
    userId: string,
    leaderboardVisibility: LeaderboardVisibility,
  ): Promise<void> {
    await this.gamification.query(
      `INSERT INTO user_gamification (user_id, leaderboard_visibility)
       VALUES ($1::uuid, $2)
       ON CONFLICT (user_id)
       DO UPDATE SET leaderboard_visibility = EXCLUDED.leaderboard_visibility,
                     updated_at = now()`,
      [userId, leaderboardVisibility],
    );
  }

  /**
   * Email bo'yicha foydalanuvchini parol hash'i bilan qaytaradi (admin login
   * uchun — `passwordHash` select:false, shuning uchun aniq so'raladi).
   */
  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('LOWER(user.email) = LOWER(:email)', { email })
      .getOne();
  }

  /** Foydalanuvchi afzal tilini yangilaydi (login x-lang yoki profil). */
  async updateLanguage(userId: string, language: ContentLocale): Promise<void> {
    await this.usersRepository.update({ id: userId }, { language });
  }

  /**
   * Akkauntni soft-delete qiladi (DELETE /auth/account). Yozuv saqlanadi
   * (tarix/audit, PII null qilinmaydi), faqat `isActive=false` va `deleted_at`.
   * Unikal indeks `deleted_at IS NULL` bilan — telefon/email qayta ishlatiladi.
   * Sessiyalarни bekor qilish AuthService'да (token).
   */
  async softDeleteAccount(userId: string): Promise<void> {
    const user = await this.findById(userId);
    user.isActive = false;
    await this.usersRepository.save(user);
    await this.usersRepository.softDelete(userId);
  }

  /** Profil rasmini R2'ga yuklaydi va eski rasmni tozalaydi. */
  async setAvatar(userId: string, file?: Express.Multer.File): Promise<User> {
    if (!file) {
      throw new BadRequestException('storage.file_required');
    }
    const user = await this.findById(userId);

    // Avval tur/hajm tekshiriladi (xato bo'lsa yuklamaymiz), keyin yuklaymiz.
    const key = this.storage.buildImageKey(`avatars/${userId}`, file.mimetype, file.size);
    const url = await this.storage.upload({
      key,
      body: file.buffer,
      contentType: file.mimetype,
    });

    const oldKey = this.storage.keyFromUrl(user.avatarUrl);
    user.avatarUrl = url;
    const saved = await this.usersRepository.save(user);

    // Eski rasmni o'chirish — best-effort (asosiy oqimni buzmaydi).
    if (oldKey) {
      await this.storage.delete(oldKey).catch(() => undefined);
    }
    return saved;
  }

  /** Profil rasmini olib tashlaydi. */
  async removeAvatar(userId: string): Promise<User> {
    const user = await this.findById(userId);
    const key = this.storage.keyFromUrl(user.avatarUrl);
    user.avatarUrl = null;
    const saved = await this.usersRepository.save(user);
    if (key) {
      await this.storage.delete(key).catch(() => undefined);
    }
    return saved;
  }

  findByPhone(phone: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { phone } });
  }

  /** Faol foydalanuvchini id bo'yicha qaytaradi (auth — har so'rovda tekshiriladi). */
  findActiveById(id: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { id, isActive: true } });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { email } });
  }

  findByGoogleId(googleId: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { googleId } });
  }

  findByAppleId(appleId: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { appleId } });
  }

  findByTelegramId(telegramId: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { telegramId } });
  }

  /** The account for a provider id (Google `sub`, Apple `sub`, Telegram id). */
  findBySocial(profile: Pick<SocialProfile, 'provider' | 'providerId'>): Promise<User | null> {
    switch (socialIdColumn(profile.provider)) {
      case 'googleId':
        return this.findByGoogleId(profile.providerId);
      case 'appleId':
        return this.findByAppleId(profile.providerId);
      default:
        return this.findByTelegramId(profile.providerId);
    }
  }

  /**
   * Telefon OTP tasdiqlangach login yoki ro'yxatdan o'tkazadi:
   *  - Akkaunt mavjud bo'lsa — login (tasdiqlangan deb belgilanadi, ism bo'sh
   *    bo'lsa to'ldiriladi).
   *  - Akkaunt yo'q va `fullName` berilgan bo'lsa — yangi akkaunt (signup).
   *  - Akkaunt yo'q va `fullName` yo'q bo'lsa — 404 (login urinishi, akkaunt yo'q).
   */
  async loginOrRegisterByPhone(
    phone: string,
    fullName?: string,
    sourceCode?: string,
  ): Promise<LoginUser> {
    const existing = await this.findByPhone(phone);
    if (existing) {
      // Agar 'fullName' bo'lsa (register), lekin user mavjud bo'lsa — xato
      if (fullName) {
        throw new ConflictException('auth.already_registered');
      }

      let changed = false;
      if (!existing.phoneVerifiedAt) {
        existing.phoneVerifiedAt = new Date();
        changed = true;
      }
      const user = changed ? await this.usersRepository.save(existing) : existing;
      return { user, isNew: false };
    }

    if (!fullName) {
      throw new NotFoundException('auth.not_registered');
    }

    try {
      const user = await this.usersRepository.save(
        this.usersRepository.create({
          phone,
          fullName,
          authProvider: AuthProvider.PHONE,
          phoneVerifiedAt: new Date(),
          // Manba faqat shu yerda — yangi qatorda — yoziladi.
          // Mavjud foydalanuvchi boshqa havola bilan kirsa birinchi
          // manba o'zgarmaydi (`user.entity.ts` izohi).
          sourceCode: sourceCode ?? null,
        }),
      );
      return { user, isNew: true };
    } catch (error: any) {
      if (error.code === '23505' || error.driverError?.code === '23505') {
        // Parallel so'rov yaratib ulgurgan — bu so'rov uchun yangi emas.
        const concurrentUser = await this.findByPhone(phone);
        if (concurrentUser) return { user: concurrentUser, isNew: false };
      }
      throw error;
    }
  }

  /**
   * OAuth (Google/Apple) profili bo'yicha topadi yoki yaratadi.
   */
  async findOrCreateBySocial(profile: SocialProfile, sourceCode?: string): Promise<LoginUser> {
    const idColumn = socialIdColumn(profile.provider);
    const byProvider = await this.findBySocial(profile);

    if (byProvider) {
      return { user: byProvider, isNew: false };
    }

    if (profile.email) {
      const byEmail = await this.findByEmail(profile.email);
      // Admin akkaunti faqat email + parol bilan kiradi: ijtimoiy tarmoq
      // orqali unga avtomatik ulanish rol oshirish yo'li bo'lardi.
      if (byEmail && byEmail.role !== Role.USER) {
        throw new ConflictException('auth.social_admin_email');
      }
      if (byEmail) {
        byEmail[idColumn] = profile.providerId;
        return { user: await this.usersRepository.save(byEmail), isNew: false };
      }
    }

    const newUser = this.usersRepository.create({
      authProvider: profile.provider,
      email: profile.email ?? null,
      fullName: profile.fullName ?? null,
      sourceCode: sourceCode ?? null,
    });
    newUser[idColumn] = profile.providerId;

    return { user: await this.usersRepository.save(newUser), isNew: true };
  }

  /**
   * Registration through the Mini App bot: the user shared their own contact
   * in the bot chat, so the phone number is verified by Telegram.
   *
   *  - This Telegram account is already linked: nothing changes.
   *  - An account with this phone exists: Telegram is linked to it, so the
   *    mobile app and the Mini App open the same account.
   *  - Otherwise a new account is created with the phone and the Telegram
   *    name; it can sign in to the mobile app with this phone number.
   */
  async registerFromTelegramContact(
    phone: string,
    telegramId: string,
    fullName?: string,
  ): Promise<LoginUser> {
    const linked = await this.findByTelegramId(telegramId);
    if (linked) {
      return { user: linked, isNew: false };
    }

    const byPhone = await this.findByPhone(phone);
    if (byPhone) {
      // Same rule as the other social sign-ins: an admin account is never
      // reachable through a linked social account.
      if (byPhone.role !== Role.USER) {
        throw new ConflictException('auth.social_admin_email');
      }
      byPhone.telegramId = telegramId;
      if (!byPhone.phoneVerifiedAt) {
        byPhone.phoneVerifiedAt = new Date();
      }
      if (!byPhone.fullName && fullName) {
        byPhone.fullName = fullName;
      }
      return { user: await this.usersRepository.save(byPhone), isNew: false };
    }

    try {
      const user = await this.usersRepository.save(
        this.usersRepository.create({
          phone,
          fullName: fullName || null,
          telegramId,
          authProvider: AuthProvider.TELEGRAM,
          phoneVerifiedAt: new Date(),
        }),
      );
      return { user, isNew: true };
    } catch (error: any) {
      if (error.code === '23505' || error.driverError?.code === '23505') {
        // A parallel update created it first.
        const concurrent =
          (await this.findByTelegramId(telegramId)) ?? (await this.findByPhone(phone));
        if (concurrent) return { user: concurrent, isNew: false };
      }
      throw error;
    }
  }

  /** Ijtimoiy tarmoqni (Google/Apple) joriy akkauntga bog'lash */
  async linkSocialAccount(userId: string, profile: SocialProfile): Promise<User> {
    const existing = await this.findBySocial(profile);

    if (existing && existing.id !== userId) {
      throw new ConflictException(
        `Ushbu ${SOCIAL_LABEL[profile.provider as SocialProvider]} akkaunt allaqachon boshqa foydalanuvchiga ulangan.`,
      );
    }

    const user = await this.findById(userId);
    user[socialIdColumn(profile.provider)] = profile.providerId;

    if (profile.email && !user.email) {
      user.email = profile.email;
    }

    return this.usersRepository.save(user);
  }

  /** Telefon raqamni joriy akkauntga bog'lash */
  async linkPhone(userId: string, phone: string): Promise<User> {
    const existing = await this.findByPhone(phone);
    if (existing && existing.id !== userId) {
      throw new ConflictException('auth.already_registered');
    }
    const user = await this.findById(userId);
    user.phone = phone;
    user.phoneVerifiedAt = new Date();
    return this.usersRepository.save(user);
  }

  /** Akkauntdan ulangan ijtimoiy tarmoq yoki telefonni uzish */
  async unlinkAccount(userId: string, provider: LinkableProvider): Promise<User> {
    const user = await this.findById(userId);

    let linkCount = 0;
    if (user.phone) linkCount++;
    if (user.googleId) linkCount++;
    if (user.appleId) linkCount++;
    if (user.telegramId) linkCount++;

    if (linkCount <= 1) {
      throw new BadRequestException('Kamida bitta ulanish usuli qolishi shart!');
    }

    if (provider === 'GOOGLE' && user.googleId) {
      user.googleId = null;
    } else if (provider === 'APPLE' && user.appleId) {
      user.appleId = null;
    } else if (provider === 'TELEGRAM' && user.telegramId) {
      user.telegramId = null;
    } else if (provider === 'PHONE' && user.phone) {
      user.phone = null;
      user.phoneVerifiedAt = null;
    } else {
      throw new BadRequestException('Bu usul ulanmagan.');
    }

    // Agar asosiy authProvider aynan shu bo'lsa, boshqasiga o'zgartirib qo'yamiz
    if (user.authProvider === provider) {
      if (user.phone) user.authProvider = AuthProvider.PHONE;
      else if (user.googleId) user.authProvider = AuthProvider.GOOGLE;
      else if (user.appleId) user.authProvider = AuthProvider.APPLE;
      else if (user.telegramId) user.authProvider = AuthProvider.TELEGRAM;
    }

    return this.usersRepository.save(user);
  }
}
