import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { I18nContext } from 'nestjs-i18n';
import { QueryFailedError } from 'typeorm';
import { ApiErrorResponse } from '@common/interfaces';
import { TelegramAlertService } from '../telegram/telegram-alert.service';

/**
 * Global xato ushlovchi. Barcha exception'larni yagona JSON formatga keltiradi,
 * server xatolarini loglaydi va xabarni (iloji bo'lsa) i18n orqali tarjima qiladi.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(private readonly telegram: TelegramAlertService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const i18n = I18nContext.current();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let errors: unknown;
    /** Mashina o'qiydigan sabab kodi (masalan SESSION_REPLACED) — ixtiyoriy. */
    let code: string | undefined;
    /** Kod bilan birga keladigan ma'lumot (masalan `DEVICE_LIMIT` qurilmalar ro'yxati). */
    let details: unknown;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const res = exception.getResponse();

      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null) {
        const body = res as Record<string, any>;
        // class-validator xatolari: message — massiv
        if (Array.isArray(body.message)) {
          message = i18n?.t('common.validation_failed') ?? 'Validation failed';
          errors = body.message;
        } else {
          message = body.message ?? message;
        }
        if (typeof body.code === 'string') {
          code = body.code;
          details = body.details;
        }
      }

      // Exception i18n kaliti bilan tashlangan bo'lsa (masalan 'auth.invalid_token'),
      // uni markazlashgan tarzda tarjima qilamiz.
      message = this.translateIfKey(message, i18n);
    } else if (
      exception instanceof QueryFailedError &&
      (exception.driverError as { code?: string })?.code === '23505'
    ) {
      // Postgres unique-violation (masalan band telefon, email) — 409.
      statusCode = HttpStatus.CONFLICT;
      message = i18n?.t('common.conflict') ?? 'Conflict';
    } else if (this.isFileTooLarge(exception)) {
      // Multer fayl hajmi chegarasidan oshdi — 413.
      statusCode = HttpStatus.PAYLOAD_TOO_LARGE;
      message = i18n?.t('storage.file_too_large') ?? 'File too large';
    } else if (exception instanceof Error) {
      // Kutilmagan server xatosi — to'liq loglanadi, foydalanuvchiga generic xabar
      this.logger.error(`Unhandled exception on ${request.method} ${request.url}`, exception.stack);

      // Xatoni Telegram guruhga jo'natish
      this.sendToTelegram(request.method, request.url, exception);

      message = i18n?.t('common.internal_error') ?? message;
    }

    const errorBody: ApiErrorResponse = {
      success: false,
      statusCode,
      message,
      ...(code !== undefined ? { code } : {}),
      ...(details !== undefined ? { details } : {}),
      ...(errors !== undefined ? { errors } : {}),
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    response.status(statusCode).json(errorBody);
  }

  /**
   * Xabar i18n kalitiga o'xshasa (masalan `auth.invalid_token`) — tarjima qiladi.
   * Topilmasa nestjs-i18n kalitning o'zini qaytaradi, shunda original xabar saqlanadi.
   */
  /** Multer fayl hajmi xatosi (LIMIT_FILE_SIZE)? */
  private isFileTooLarge(exception: unknown): boolean {
    return (
      exception instanceof Error &&
      exception.name === 'MulterError' &&
      (exception as { code?: string }).code === 'LIMIT_FILE_SIZE'
    );
  }

  private translateIfKey(message: string, i18n?: I18nContext): string {
    if (!i18n || !/^[a-z0-9_]+\.[a-z0-9_.]+$/i.test(message)) {
      return message;
    }
    const translated = i18n.t(message);
    return typeof translated === 'string' && translated !== message ? translated : message;
  }

  /** Kutilmagan server xatosini Telegram guruhga yuboradi (throttling bilan). */
  private sendToTelegram(method: string, url: string, exception: Error): void {
    this.telegram.alert('unhandled-exception', '🚨 *Falaq Backend Error*', [
      `*URL:* \`${method} ${url}\``,
      `*Message:* ${exception.message}`,
      '*Stack:*',
      '```',
      `${exception.stack?.substring(0, 500)}...`,
      '```',
    ]);
  }
}
