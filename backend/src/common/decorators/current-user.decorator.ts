import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthenticatedUser } from '@common/interfaces';

/**
 * Autentifikatsiya qilingan foydalanuvchini (yoki uning bitta maydonini)
 * controller metodiga inject qiladi.
 *
 * @example
 * findMe(@CurrentUser() user: AuthenticatedUser) {}
 * findMe(@CurrentUser('id') userId: string) {}
 */
export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;

    if (!user) {
      return undefined;
    }

    return data ? user[data] : user;
  },
);
