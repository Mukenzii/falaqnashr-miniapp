import { verifiedEmail } from './verified-email';
import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { AuthProvider } from '@common/enums';
import { SocialProfile } from '@modules/users/users.service';
import { verifyTelegramInitData } from './telegram-init-data';

const APPLE_ISSUER = 'https://appleid.apple.com';
const APPLE_KEYS_URL = new URL('https://appleid.apple.com/auth/keys');

/**
 * Google va Apple tomonidan berilgan token'larni tekshiradi va yagona
 * `SocialProfile` shaklига keltiradi. Klient (mobil/web) native SDK orqali
 * token oladi va backend faqat uni tasdiqlaydi.
 */
@Injectable()
export class SocialAuthService {
  private readonly googleClient = new OAuth2Client();
  private readonly appleJwks = createRemoteJWKSet(APPLE_KEYS_URL);

  private readonly googleClientIds: string[];
  private readonly appleClientIds: string[];
  private readonly telegramBotToken?: string;
  private readonly telegramAuthMaxAge: number;

  constructor(config: ConfigService) {
    this.googleClientIds = config.get<string[]>('oauth.google.clientIds') ?? [];
    this.appleClientIds = config.get<string[]>('oauth.apple.clientIds') ?? [];
    this.telegramBotToken = config.get<string>('oauth.telegram.botToken') || undefined;
    this.telegramAuthMaxAge = config.get<number>('oauth.telegram.authMaxAge') ?? 3600;
  }

  async verifyGoogle(idToken: string): Promise<SocialProfile> {
    if (!this.googleClientIds.length) {
      throw new ServiceUnavailableException('auth.oauth_not_configured');
    }

    let payload;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken,
        audience: this.googleClientIds,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('auth.google_auth_failed');
    }

    if (!payload?.sub) {
      throw new UnauthorizedException('auth.google_auth_failed');
    }

    return {
      provider: AuthProvider.GOOGLE,
      providerId: payload.sub,
      email: verifiedEmail(payload.email, payload.email_verified),
      fullName: payload.name ?? null,
    };
  }

  async verifyApple(identityToken: string, fullName?: string): Promise<SocialProfile> {
    if (!this.appleClientIds.length) {
      throw new ServiceUnavailableException('auth.oauth_not_configured');
    }

    let payload;
    try {
      const result = await jwtVerify(identityToken, this.appleJwks, {
        issuer: APPLE_ISSUER,
        audience: this.appleClientIds,
      });
      payload = result.payload;
    } catch {
      throw new UnauthorizedException('auth.apple_auth_failed');
    }

    if (!payload.sub) {
      throw new UnauthorizedException('auth.apple_auth_failed');
    }

    return {
      provider: AuthProvider.APPLE,
      providerId: payload.sub,
      email: verifiedEmail(payload.email, payload.email_verified),
      fullName: fullName ?? null,
    };
  }

  /**
   * Telegram Mini App `initData` (the client sends `Telegram.WebApp.initData`
   * unmodified). Telegram does not provide an email.
   */
  verifyTelegram(initData: string): SocialProfile {
    if (!this.telegramBotToken) {
      throw new ServiceUnavailableException('auth.oauth_not_configured');
    }

    const tgUser = verifyTelegramInitData(initData, this.telegramBotToken, this.telegramAuthMaxAge);
    if (!tgUser) {
      throw new UnauthorizedException('auth.telegram_auth_failed');
    }

    return {
      provider: AuthProvider.TELEGRAM,
      providerId: tgUser.id,
      email: null,
      fullName: tgUser.fullName,
    };
  }
}
