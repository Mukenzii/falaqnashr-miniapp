import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { AdminInvitesService } from './admin-invites.service';
import { AdminInviteDto, AdminInviteFilterDto, RejectInviteDto } from './dto/admin-invite.dto';

/** Takliflar moderatsiyasi (social.md §10). */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/invites')
export class AdminInvitesController {
  constructor(private readonly invites: AdminInvitesService) {}

  @ApiOperation({
    summary: "Takliflar ro'yxati",
    description:
      'Signal (`flags[]`) — qurilma mosligi, oylik limit va qisqa vaqtdagi ko‘p taklif. ' +
      '`inviteeMinutes` — do‘stning **taklifdan keyingi** valid daqiqasi.',
  })
  @ApiOkPaginated(AdminInviteDto)
  @Get()
  @ResponseMessage('common.ok')
  list(@Query() filter: AdminInviteFilterDto) {
    return this.invites.paginate(filter);
  }

  @ApiOperation({
    summary: 'Taklifni rad etish',
    description:
      'Mukofot berilgan bo‘lsa teskari ledger yozuvi bilan qaytariladi (balans 0 dan ' +
      'pastga tushmaydi). Sabab majburiy, qaror audit jurnaliga yoziladi.',
  })
  @ApiOkData(AdminInviteDto)
  @Post(':id/reject')
  @ResponseMessage('common.ok')
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: RejectInviteDto,
  ) {
    return this.invites.reject(id, adminId, dto.reason);
  }
}
