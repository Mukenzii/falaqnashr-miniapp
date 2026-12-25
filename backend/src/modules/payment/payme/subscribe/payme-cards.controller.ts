import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ResponseMessage } from '@common/decorators';
import { ApiOkData } from '@common/swagger';
import { PaymeCardsService } from './payme-cards.service';
import {
  PaymeCardConfigDto,
  PaymeCardDto,
  PaymeCardListDto,
  RegisterCardDto,
} from './dto/payme-card.dto';

/**
 * Saqlangan Payme kartalari (Subscribe API).
 *
 * Karta raqami bu endpointlarga **kelmaydi**: ilova `cards.create`,
 * `cards.get_verify_code` va `cards.verify` ni Payme bilan to'g'ridan
 * bajaradi (`X-Auth` da faqat `merchant_id`, u `GET /payments/payme/cards/config`
 * dan olinadi), bizga faqat tasdiqlangan tokenni yuboradi.
 */
@ApiTags('payme')
@ApiBearerAuth('access-token')
@Controller('payments/payme/cards')
export class PaymeCardsController {
  constructor(private readonly cards: PaymeCardsService) {}

  @ApiOperation({
    summary: 'Tasdiqlangan karta tokenini saqlash',
    description:
      "Server tokenni `cards.check` bilan **o'zi tekshiradi**: tasdiqlanmagan " +
      "(`verify: false`) yoki takroriy to'lovga yopiq (`recurrent: false`) token " +
      'saqlanmaydi. Idempotent — bir token ikkinchi marta yuborilsa dubl yaratilmaydi.',
  })
  @ApiOkData(PaymeCardDto)
  @ResponseMessage('payme.card_saved')
  // Har chaqiruv Payme'ga tashqi so'rov yuboradi.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  async register(
    @CurrentUser('id') userId: string,
    @Body() dto: RegisterCardDto,
  ): Promise<PaymeCardDto> {
    return PaymeCardDto.from(await this.cards.register(userId, dto.token));
  }

  @ApiOperation({
    summary: "Karta qo'shish uchun sozlama",
    description:
      "Kassa id'si va Subscribe API endpointi — ilova `cards.create`/`cards.verify` " +
      'ni Payme bilan to`g`ridan bajarishi uchun. Kassa kaliti qaytmaydi.',
  })
  @ApiOkData(PaymeCardConfigDto)
  @Get('config')
  config(): PaymeCardConfigDto {
    return this.cards.clientConfig();
  }

  @ApiOperation({ summary: 'Saqlangan kartalar' })
  @ApiOkData(PaymeCardListDto)
  @Get()
  async list(@CurrentUser('id') userId: string): Promise<PaymeCardListDto> {
    const items = await this.cards.list(userId);
    return { items: items.map(PaymeCardDto.from) };
  }

  @ApiOperation({
    summary: 'Standart kartani tanlash',
    description: "Avto-yangilash va bir bosishli to'lov shu kartadan boshlaydi.",
  })
  @ApiOkData(PaymeCardDto)
  @Patch(':id/default')
  async setDefault(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) cardId: string,
  ): Promise<PaymeCardDto> {
    return PaymeCardDto.from(await this.cards.setDefault(userId, cardId));
  }

  @ApiOperation({
    summary: "Kartani o'chirish",
    description: "Token Payme tomonida ham o'chiriladi (`cards.remove`).",
  })
  @ApiOkData()
  @ResponseMessage('payme.card_removed')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Delete(':id')
  async remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) cardId: string,
  ): Promise<null> {
    await this.cards.remove(userId, cardId);
    return null;
  }
}
