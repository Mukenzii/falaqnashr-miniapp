import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { AdminGamificationService } from './admin-gamification.service';
import {
  AntiCheatSummaryDto,
  AntiCheatUserDto,
  AntiCheatUsersFilterDto,
} from './dto/admin-gamification.dto';

/**
 * Anti-cheat sahifasining ro'yxati va yuqori qatori
 * (`moderation.md` §3.5, §3.6).
 *
 * Alohida kontroller: yo'l `admin/anti-cheat` ostida, sessiya
 * endpointlari esa `admin/activity/sessions` da.
 */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/anti-cheat')
export class AdminAntiCheatUsersController {
  constructor(private readonly admin: AdminGamificationService) {}

  @ApiOperation({
    summary: 'Shubhali foydalanuvchilar',
    description:
      'Bayroqli sessiyasi borlar **va** kuzatuvdagilar. Kuzatuvdagi odamning hozir ' +
      'ochiq ishi bo‘lmasligi mumkin, lekin u ro‘yxatda ko‘rinib turadi — kuzatuvning ' +
      'maqsadi shu. Tartib: `openCases DESC, lastFlaggedAt DESC`.',
  })
  @ApiOkPaginated(AntiCheatUserDto)
  @Get('users')
  users(@Query() filter: AntiCheatUsersFilterDto) {
    return this.admin.antiCheatUsers(filter);
  }

  @ApiOperation({
    summary: 'Anti-cheat xulosasi',
    description: 'Sahifaning yuqori qatori: ochiq ishlar, oxirgi sutka, oxirgi 30 kun.',
  })
  @ApiOkData(AntiCheatSummaryDto)
  @Get('summary')
  summary() {
    return this.admin.antiCheatSummary();
  }
}
