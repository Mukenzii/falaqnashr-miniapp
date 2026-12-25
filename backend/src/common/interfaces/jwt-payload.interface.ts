import { Role } from '@common/enums';

/**
 * JWT ichida saqlanadigan ma'lumot (claims).
 */
export interface JwtPayload {
  /** User id (subject) */
  sub: string;
  /** Foydalanuvchi roli */
  role: Role;
  /** Qaysi qurilmadan login qilingani (device registration) */
  deviceId?: string;
  /** Faqat refresh token'da: sessiya identifikatori (rotatsiya shu bo'yicha). */
  jti?: string;
}

/**
 * Token tekshirilgandan so'ng `request.user`ga joylanadigan obyekt.
 */
export interface AuthenticatedUser {
  id: string;
  role: Role;
  deviceId?: string;
}
