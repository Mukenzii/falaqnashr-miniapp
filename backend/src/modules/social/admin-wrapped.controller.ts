import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { requestContext } from '@modules/audit/audit.service';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData } from '@common/swagger';
import { AdminWrappedService } from './admin-wrapped.service';
import { WrappedRecomputeDto, WrappedStatusDto, WrappedYearQueryDto } from './dto/wrapped.dto';

/** Yil yakunini qayta hisoblash (`social.md` §11). */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/wrapped')
export class AdminWrappedController {
  constructor(private readonly admin: AdminWrappedService) {}

  @ApiOperation({
    summary: 'Yil yakuni holati',
    description:
      'Hech hisoblanmagan bo‘lsa `200` va raqamlar `null` (404 emas). ' +
      'Panel `QUEUED`/`RUNNING` holatida har 3 soniyada so‘raydi.',
  })
  @ApiOkData(WrappedStatusDto)
  @Get('status')
  status(@Query() query: WrappedYearQueryDto) {
    return this.admin.status(query.year);
  }

  @ApiOperation({
    summary: 'Qayta hisoblashni boshlash',
    description:
      'Og‘ir ish — navbatga qo‘yiladi. Oyna yopiq bo‘lsa ham ishlaydi va **mavjud** ' +
      'hisobotlarni ham yangilaydi. Allaqachon ketayotgan bo‘lsa — `400`.',
  })
  @ApiOkData(WrappedStatusDto)
  @Post('recompute')
  @ResponseMessage('social.wrapped_queued')
  recompute(
    @CurrentUser('id') adminId: string,
    @Body() dto: WrappedRecomputeDto,
    @Req() req: Request,
  ) {
    return this.admin.enqueue(dto.year, adminId, requestContext(req));
  }
}
