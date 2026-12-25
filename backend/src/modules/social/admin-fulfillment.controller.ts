import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { requestContext } from '@modules/audit/audit.service';
import {
  FulfillmentDto,
  FulfillmentFilterDto,
  FulfillmentPatchDto,
  FulfillmentStatusDto,
} from './dto/fulfillment.dto';
import { FulfillmentService } from './fulfillment.service';

/** Yetkazib berish navbati (social.md §9). */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/fulfillments')
export class AdminFulfillmentController {
  constructor(private readonly fulfillments: FulfillmentService) {}

  @ApiOperation({
    summary: 'Yetkazib berish navbati',
    description:
      'Tartib — **FIFO**: eng eski element birinchi. `status` vergul bilan bir nechta ' +
      'bo‘lishi mumkin (`PENDING_FULFILLMENT,FAILED` — panelning "Navbat" filtri). ' +
      '`search` — ism, telefon, manzildagi telefon, kuzatuv raqami yoki sovg‘a nomi.',
  })
  @ApiOkPaginated(FulfillmentDto)
  @Get()
  @ResponseMessage('common.ok')
  list(@Query() filter: FulfillmentFilterDto) {
    return this.fulfillments.paginate(filter);
  }

  @ApiOperation({
    summary: 'Holatni o‘zgartirish',
    description:
      '`DELIVERED` va `CANCELLED` — yakuniy, ulardan chiqish yo‘li yo‘q. Bekor qilishda ' +
      'sabab **majburiy**. `PENDING_FULFILLMENT` ga o‘tishda manzil to‘liq bo‘lishi shart ' +
      '(`requiresAddress: false` bo‘lsa faqat ism va telefon). Har o‘tish tarixga va ' +
      'audit jurnaliga yoziladi.\n\n' +
      '`DELIVERED` da inventar elementi `CLAIMED`, `CANCELLED` da `EXPIRED` bo‘ladi — ' +
      'foydalanuvchi ilovada "kutilmoqda" holatida qolib ketmasin.',
  })
  @ApiOkData(FulfillmentDto)
  @Post(':id/status')
  @ResponseMessage('common.ok')
  setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: FulfillmentStatusDto,
    @Req() req: Request,
  ) {
    return this.fulfillments.setStatus(id, adminId, dto, requestContext(req));
  }

  @ApiOperation({
    summary: 'Manzil va izohni tahrirlash',
    description:
      'Holat **o‘zgarmaydi**. Manzilni faqat `PENDING_CLAIM`, `PENDING_FULFILLMENT` va ' +
      '`SHIPPED` holatlarida tahrirlash mumkin. `operatorNote` — faqat adminlar ko‘radi.',
  })
  @ApiOkData(FulfillmentDto)
  @Patch(':id')
  @ResponseMessage('common.ok')
  patch(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: FulfillmentPatchDto,
    @Req() req: Request,
  ) {
    return this.fulfillments.patch(id, adminId, dto, requestContext(req));
  }

  @ApiOperation({
    summary: 'Raqamli sovg‘ani qayta berish',
    description:
      'Faqat `kind: DIGITAL` va `status: FAILED` element uchun. **Hozircha qayta berish ' +
      'yo‘li yo‘q** (obuna va promokod sovrinlari foydalanuvchining "Sovg‘ani olish" ' +
      'amali orqali beriladi), shuning uchun amal xato qaytaradi va urinish audit ' +
      'jurnaliga yoziladi.',
  })
  @ApiOkData(FulfillmentDto)
  @Post(':id/retry')
  @ResponseMessage('common.ok')
  retry(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
  ) {
    return this.fulfillments.retry(id, adminId, requestContext(req));
  }
}
