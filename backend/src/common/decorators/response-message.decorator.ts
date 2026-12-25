import { SetMetadata } from '@nestjs/common';

export const RESPONSE_MESSAGE_KEY = 'responseMessage';

/**
 * Muvaffaqiyatli javob uchun xabar (i18n kaliti) belgilaydi.
 * TransformInterceptor uni tarjima qilib javobga qo'shadi.
 *
 * @example
 * @ResponseMessage('auth.login_success')
 * @Post('login')
 * login() {}
 */
export const ResponseMessage = (key: string) => SetMetadata(RESPONSE_MESSAGE_KEY, key);
