import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthenticatedUser, JwtPayload } from '@common/interfaces';
import { RedisService } from '@redis';
import { denylistKey } from '../auth.constants';

/**
 * Access token imzo + muddatini tekshiradi (stateless). DB'ga bormaydi —
 * faqat **Redis denylist**ni tekshiradi: bloklangan/o'chirilgan foydalanuvchi
 * (TokenService.denyUser orqali) darhol chiqariladi, aks holda payload'dan
 * AuthenticatedUser quriladi (~0.1ms). Denylist kaliti faqat bloklanganlar
 * uchun bor, shuning uchun oddiy so'rovda bir yengil Redis GET.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly redis: RedisService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('jwt.accessSecret')!,
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (await this.redis.get(denylistKey(payload.sub))) {
      throw new UnauthorizedException('auth.unauthorized');
    }
    return {
      id: payload.sub,
      role: payload.role,
      deviceId: payload.deviceId,
    };
  }
}
