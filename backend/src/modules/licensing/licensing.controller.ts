import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators';
import { ApiOkData } from '@common/swagger';
import { LicensingService } from './licensing.service';
import { ContentRequestDto, DeliveryDto, LicenseDto } from './dto/delivery.dto';

@ApiTags('licensing')
@ApiBearerAuth('access-token')
@Controller()
export class LicensingController {
  constructor(private readonly licensing: LicensingService) {}

  @ApiOperation({
    summary: "To'liq kontentni olish (kirish tekshiruvi + qurilma kaliti)",
    description:
      "Kirish (xarid/obuna) tekshiriladi, DEK qurilma kaliti bilan o'raladi, " +
      'signed URL + litsenziya (30 kun) qaytadi. Kontent server orqali oqmaydi.',
  })
  @ApiOkData(DeliveryDto)
  @Post('books/:bookId/content')
  deliver(
    @CurrentUser('id') userId: string,
    @Param('bookId', ParseUUIDPipe) bookId: string,
    @Body() dto: ContentRequestDto,
  ) {
    return this.licensing.deliver(userId, bookId, dto);
  }

  @ApiOperation({ summary: 'Mening faol litsenziyalarim (kutubxona)' })
  @ApiOkData(LicenseDto, { isArray: true })
  @Get('licenses/me')
  listMine(@CurrentUser('id') userId: string) {
    return this.licensing.listMine(userId);
  }
}
