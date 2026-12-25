import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '@common/decorators';
import { Role } from '@common/enums';
import { AuthenticatedUser } from '@common/interfaces';

/**
 * `@Roles(...)` bilan belgilangan endpoint'larga faqat ruxsat etilgan
 * rollar kira oladi. Rol belgilanmagan bo'lsa — hammaga ochiq (auth bor holatda).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;

    if (!user || !requiredRoles.includes(user.role)) {
      // Xabar AllExceptionsFilter'da i18n orqali tarjima qilinadi.
      throw new ForbiddenException('auth.forbidden');
    }

    return true;
  }
}
