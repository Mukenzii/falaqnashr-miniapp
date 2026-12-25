import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, ResponseMessage } from '@common/decorators';
import { GiftsService } from './gifts.service';
import { CreateGiftDto, RedeemGiftDto } from './dto/gift.dto';

/** Kod bilan ishlaydigan endpointlar — kod taxmin qilishga qarshi qattiqroq limit. */
const GIFT_CODE_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

/** Sovg'a obunasi (B13, BACKEND_API §3.31e). */
@ApiTags('gifts')
@ApiBearerAuth('access-token')
@Controller('gifts')
export class GiftsController {
  constructor(private readonly gifts: GiftsService) {}

  @ApiOperation({
    summary: "Sovg'a obunasini boshlash — keyin Payme checkout `type: gift`, `orderId: id`",
  })
  @Post()
  @ResponseMessage('common.created')
  create(@CurrentUser('id') userId: string, @Body() dto: CreateGiftDto) {
    return this.gifts.create(userId, dto);
  }

  @ApiOperation({ summary: "Men yuborgan (to'langan) sovg'alar" })
  @Get('sent')
  listSent(@CurrentUser('id') userId: string) {
    return this.gifts.listSent(userId);
  }

  @ApiOperation({ summary: "Mening telefonimga atalgan, qabul qilinmagan sovg'alar" })
  @Get('received')
  listReceived(@CurrentUser('id') userId: string) {
    return this.gifts.listReceived(userId);
  }

  @ApiOperation({ summary: "Sovg'ani qabul qilish" })
  @Throttle(GIFT_CODE_THROTTLE)
  @Post('redeem')
  redeem(@CurrentUser('id') userId: string, @Body() dto: RedeemGiftDto) {
    return this.gifts.redeem(userId, dto.code);
  }

  @ApiOperation({ summary: "Kod bo'yicha sovg'a (qabul qilishdan oldingi ekran)" })
  @Throttle(GIFT_CODE_THROTTLE)
  @Get(':code')
  preview(@CurrentUser('id') userId: string, @Param('code') code: string) {
    return this.gifts.preview(userId, code);
  }
}
