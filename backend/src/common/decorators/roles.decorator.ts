import { SetMetadata } from '@nestjs/common';
import { Role } from '@common/enums';

export const ROLES_KEY = 'roles';

/**
 * Endpoint'ga kira oladigan rollarni belgilaydi. RolesGuard tekshiradi.
 *
 * @example
 * @Roles(Role.ADMIN, Role.SUPER_ADMIN)
 * @Post('books')
 * createBook() {}
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
