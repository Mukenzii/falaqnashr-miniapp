import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiResponse } from '@common/interfaces';
import { RESPONSE_MESSAGE_KEY } from '@common/decorators/response-message.decorator';
import { I18nContext } from 'nestjs-i18n';

/**
 * Barcha muvaffaqiyatli javoblarni yagona `ApiResponse` formatiga o'raydi.
 * `@ResponseMessage('key')` orqali xabar (i18n kaliti) belgilash mumkin.
 */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<ApiResponse<T>> {
    const ctx = context.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const messageKey = this.reflector.getAllAndOverride<string>(RESPONSE_MESSAGE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    return next.handle().pipe(
      map((data) => {
        const i18n = I18nContext.current();
        const translated = messageKey ? i18n?.t(messageKey) : undefined;
        const message: string = (typeof translated === 'string' ? translated : messageKey) || 'OK';

        return {
          success: true as const,
          statusCode: response.statusCode,
          message,
          data,
          timestamp: new Date().toISOString(),
          path: request.url,
        };
      }),
    );
  }
}
