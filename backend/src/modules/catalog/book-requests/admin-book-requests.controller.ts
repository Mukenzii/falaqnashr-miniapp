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
import { requestContext } from '@modules/audit/audit.service';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { BookRequestsService } from './book-requests.service';
import {
  AdminBookRequestFilterDto,
  BookRequestGroupDto,
  MergeBookRequestsDto,
  UpdateBookRequestDto,
} from './dto/book-request.dto';

/** Kitob so'rovlari — adminka (`moderation.md` §5). */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/book-requests')
export class AdminBookRequestsController {
  constructor(private readonly requests: BookRequestsService) {}

  @ApiOperation({
    summary: 'So‘rov guruhlari',
    description: 'Standart tartib — eng ko‘p so‘ralgani; `sort=recent` — eng yangisi.',
  })
  @ApiOkPaginated(BookRequestGroupDto)
  @Get()
  list(@Query() filter: AdminBookRequestFilterDto) {
    return this.requests.list(filter);
  }

  @ApiOperation({ summary: 'Guruh va so‘raganlar ro‘yxati' })
  @ApiOkData(BookRequestGroupDto)
  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.requests.detail(id);
  }

  @ApiOperation({
    summary: 'Holatni yangilash',
    description:
      '`PUBLISHED` — **yakuniy**: boshqa holatga o‘tkazib bo‘lmaydi (izohni yangilash ' +
      'mumkin) va unga birinchi o‘tishda so‘raganlarga bir marta xabar yuboriladi.',
  })
  @ApiOkData(BookRequestGroupDto)
  @Patch(':id')
  @ResponseMessage('common.updated')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: UpdateBookRequestDto,
    @Req() req: Request,
  ) {
    return this.requests.update(id, adminId, dto, requestContext(req));
  }

  @ApiOperation({
    summary: 'Guruhlarni birlashtirish',
    description:
      'Manba guruhlarning so‘rovlari asosiyga ko‘chadi, sanoq **noyob foydalanuvchilar** ' +
      'bo‘yicha qayta hisoblanadi. Manba kalitlari asosiy guruhga alias bo‘lib qoladi — ' +
      'o‘sha yozilishdagi keyingi so‘rovlar ham shu yerga tushadi.',
  })
  @ApiOkData(BookRequestGroupDto)
  @Post(':id/merge')
  @ResponseMessage('common.updated')
  merge(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: MergeBookRequestsDto,
    @Req() req: Request,
  ) {
    return this.requests.merge(id, adminId, dto, requestContext(req));
  }
}
