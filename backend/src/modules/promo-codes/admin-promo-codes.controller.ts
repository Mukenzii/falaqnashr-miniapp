import {
  Body,
  Controller,
  Delete,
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
import { requestContext } from '@modules/audit/audit.service';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { PaginationDto } from '@common/dto';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { PromoCodesService } from './promo-codes.service';
import {
  AdminPromoCodeFilterDto,
  CreatePromoCodeDto,
  GeneratePromoCodesDto,
  GeneratedPromoCodesDto,
  PromoCodeDto,
  PromoRedemptionDto,
  UpdatePromoCodeDto,
} from './dto/promo-code.dto';

/** Promokodlar — adminka (`commerce-notifications-support.md` §7). */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/promo-codes')
export class AdminPromoCodesController {
  constructor(private readonly promos: PromoCodesService) {}

  @ApiOperation({
    summary: 'Promokodlar ro‘yxati',
    description: 'Eng yangisi birinchi. `search` — `code` va `note` bo‘yicha.',
  })
  @ApiOkPaginated(PromoCodeDto)
  @Get()
  list(@Query() filter: AdminPromoCodeFilterDto) {
    return this.promos.list(filter);
  }

  @ApiOperation({
    summary: 'Ommaviy generatsiya',
    description:
      'Barcha kodlar bitta tranzaksiyada yaratiladi. Alifboda `0`/`O` va ' +
      '`1`/`I` yo‘q — kodni qo‘lda yozganda adashmaslik uchun.',
  })
  @ApiOkData(GeneratedPromoCodesDto)
  @Post('generate')
  @ResponseMessage('common.created')
  generate(
    @Body() dto: GeneratePromoCodesDto,
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
  ) {
    return this.promos.generate(dto, { id: adminId, context: requestContext(req) });
  }

  @ApiOperation({ summary: 'Yangi promokod' })
  @ApiOkData(PromoCodeDto)
  @Post()
  @ResponseMessage('common.created')
  create(@Body() dto: CreatePromoCodeDto, @CurrentUser('id') adminId: string, @Req() req: Request) {
    return this.promos.createPromo(dto, { id: adminId, context: requestContext(req) });
  }

  @ApiOperation({ summary: 'Bitta promokod' })
  @ApiOkData(PromoCodeDto)
  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.promos.detail(id);
  }

  @ApiOperation({
    summary: 'Foydalanishlar tarixi',
    description:
      'Eng yangisi birinchi, telefon masklangan. To‘lov oqimi hozir promokod ' +
      'yubormaydi, shuning uchun ro‘yxat **bo‘sh qaytadi** — bu kutilgan holat.',
  })
  @ApiOkPaginated(PromoRedemptionDto)
  @Get(':id/redemptions')
  redemptions(@Param('id', ParseUUIDPipe) id: string, @Query() pagination: PaginationDto) {
    return this.promos.redemptions(id, pagination);
  }

  @ApiOperation({
    summary: 'Promokodni yangilash',
    description:
      'Foydalanilgan kod **qiymatini** o‘zgartirib bo‘lmaydi; o‘sha kodni ' +
      'qaytarib yuborish xato emas.',
  })
  @ApiOkData(PromoCodeDto)
  @Patch(':id')
  @ResponseMessage('common.updated')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePromoCodeDto,
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
  ) {
    return this.promos.updatePromo(id, dto, { id: adminId, context: requestContext(req) });
  }

  @ApiOperation({
    summary: 'Promokodni o‘chirish',
    description: 'Soft-delete: tarix saqlanadi, kod endi qabul qilinmaydi.',
  })
  @Delete(':id')
  @ResponseMessage('common.deleted')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
    @Req() req: Request,
  ) {
    return this.promos.removePromo(id, { id: adminId, context: requestContext(req) });
  }
}
