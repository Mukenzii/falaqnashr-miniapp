import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '@common/decorators';

/**
 * Global guard: barcha endpoint'lar uchun access token majburiy,
 * faqat `@Public()` bilan belgilanganlar bundan mustasno.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    // isPublic holatini req ob'ektida saqlab qolamiz (handleRequest uchun)
    context.switchToHttp().getRequest().isPublic = isPublic;

    return super.canActivate(context);
  }

  handleRequest<TUser = any>(err: any, user: any, info: any, context: ExecutionContext): TUser {
    const isPublic = context.switchToHttp().getRequest().isPublic;

    if (err || !user) {
      if (isPublic) {
        return null as any; // Public routlarda tokensiz kirishga ruxsat
      }
      // Xabar AllExceptionsFilter'da i18n orqali tarjima qilinadi.
      throw err || new UnauthorizedException('auth.unauthorized');
    }
    return user as TUser;
  }
}
