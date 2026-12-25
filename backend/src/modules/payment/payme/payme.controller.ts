import {
  Body,
  Controller,
  Get,
  Logger,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { timingSafeEqual } from 'crypto';
import { CurrentUser, Public } from '@common/decorators';
import { ApiOkData } from '@common/swagger';
import { PaymeMerchantService } from './payme-merchant.service';
import { PaymeCheckoutService } from './payme-checkout.service';
import { PaymeError, PaymeErrors } from './payme-error';
import { PaymeOrderType } from './payme-order-type.enum';
import { PAYME_AUTH_LOGIN } from './payme.constants';
import {
  CheckoutDto,
  CheckoutResponseDto,
  OrderStatusResponseDto,
  PaymeRpcRequest,
} from './dto/payme-rpc.dto';

/**
 * Payme to'lov endpointlari:
 * - `POST payme` — Payme serveri chaqiradigan JSON-RPC webhook (Basic auth,
 *   xom javob — global wrapper chetlab o'tiladi).
 * - `POST payme/checkout` — mijoz uchun checkout URL (JWT).
 * - `GET payme/orders/:type/:orderId/status` — buyurtma holati polling (JWT).
 */
@ApiTags('payme')
@Controller('payments')
export class PaymeController {
  private readonly logger = new Logger(PaymeController.name);
  /** Qabul qilinadigan Merchant API kalitlari (production + test). */
  private readonly keys: string[];

  constructor(
    config: ConfigService,
    private readonly merchant: PaymeMerchantService,
    private readonly checkout: PaymeCheckoutService,
  ) {
    this.keys = [config.get<string>('payme.key'), config.get<string>('payme.testKey')].filter(
      (k): k is string => !!k,
    );
  }

  @ApiExcludeEndpoint()
  @Public()
  @SkipThrottle()
  @Post('payme')
  async webhook(@Req() req: Request, @Res() res: Response): Promise<void> {
    const body = (req.body ?? {}) as PaymeRpcRequest;
    const rpcId = body.id ?? null;

    try {
      if (!this.isAuthorized(req.headers.authorization)) {
        throw PaymeErrors.auth();
      }
      if (!body.method) {
        throw PaymeErrors.methodNotFound();
      }
      const result = await this.merchant.handle(body.method, body.params ?? {});
      res.status(200).json({ jsonrpc: '2.0', id: rpcId, result });
    } catch (err) {
      if (!(err instanceof PaymeError)) {
        this.logger.error(
          'Payme webhook kutilmagan xato',
          err instanceof Error ? err.stack : String(err),
        );
      }
      const error = err instanceof PaymeError ? err : PaymeErrors.systemError();
      res.status(200).json({ jsonrpc: '2.0', id: rpcId, error: error.toRpcError() });
    }
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Payme checkout (to'lov sahifasi) URL olish" })
  @ApiOkData(CheckoutResponseDto)
  @Post('payme/checkout')
  async createCheckout(
    @CurrentUser('id') userId: string,
    @Body() dto: CheckoutDto,
  ): Promise<CheckoutResponseDto> {
    const checkoutUrl = await this.checkout.buildCheckoutUrl(userId, dto.type, dto.orderId);
    return { checkoutUrl };
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Buyurtma to'lov holati (polling)" })
  @ApiOkData(OrderStatusResponseDto)
  @Get('payme/orders/:type/:orderId/status')
  orderStatus(
    @CurrentUser('id') userId: string,
    @Param('type', new ParseEnumPipe(PaymeOrderType)) type: PaymeOrderType,
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ): Promise<OrderStatusResponseDto> {
    return this.checkout.getOwnedOrderStatus(userId, type, orderId);
  }

  /**
   * Payme Basic auth: `Authorization: Basic base64("Paycom:{KEY}")`. Login
   * "Paycom" va kalit sozlangan kalitlardan biriga (const-time) mos kelishi kerak.
   */
  private isAuthorized(header?: string): boolean {
    if (!header?.startsWith('Basic ') || this.keys.length === 0) {
      return false;
    }
    let decoded: string;
    try {
      decoded = Buffer.from(header.slice('Basic '.length), 'base64').toString('utf8');
    } catch {
      return false;
    }
    const sep = decoded.indexOf(':');
    if (sep === -1) {
      return false;
    }
    if (decoded.slice(0, sep) !== PAYME_AUTH_LOGIN) {
      return false;
    }
    const password = decoded.slice(sep + 1);
    return this.keys.some((key) => this.safeEqual(password, key));
  }

  /** Doimiy vaqtli string solishtirish (timing attack himoyasi). */
  private safeEqual(a: string, b: string): boolean {
    const ab = Buffer.from(a, 'utf8');
    const bb = Buffer.from(b, 'utf8');
    if (ab.length !== bb.length) {
      return false;
    }
    return timingSafeEqual(ab, bb);
  }
}
