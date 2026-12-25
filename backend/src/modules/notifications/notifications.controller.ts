import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { NotificationsService } from './notifications.service';
import {
  BroadcastDto,
  NotificationDto,
  NotificationsQueryDto,
  UpdatePreferencesDto,
} from './dto/notification.dto';

@ApiTags('notifications')
@ApiBearerAuth('access-token')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @ApiOperation({
    summary: 'Mening bildirishnomalarim (sahifalangan)',
    description:
      '`?filter=unread` — "O\'qilmagan" tabi; `news` va `achievements` — ' +
      '"Yangiliklar" va "Yutuqlar" tablari. Berilmasa — barchasi.',
  })
  @ApiOkPaginated(NotificationDto)
  @Get('me')
  listMine(@CurrentUser('id') userId: string, @Query() query: NotificationsQueryDto) {
    return this.notifications.listMine(userId, query, query.filter);
  }

  @ApiOperation({ summary: "O'qilmaganlar soni (badge)" })
  @ApiOkData(undefined, { description: '{ count }' })
  @Get('me/unread-count')
  async unreadCount(@CurrentUser('id') userId: string) {
    return { count: await this.notifications.unreadCount(userId) };
  }

  @ApiOperation({ summary: "Bildirishnomani o'qilgan deb belgilash" })
  @ApiOkData(NotificationDto)
  @Patch(':id/read')
  @ResponseMessage('common.ok')
  markRead(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(userId, id);
  }

  @ApiOperation({ summary: "Hammasini o'qilgan deb belgilash" })
  @ApiOkData(undefined, { description: 'Belgilandi (data: null)' })
  @Post('read-all')
  @ResponseMessage('common.ok')
  async markAllRead(@CurrentUser('id') userId: string) {
    await this.notifications.markAllRead(userId);
    return null;
  }

  @ApiOperation({ summary: 'Bildirishnoma sozlamalarim' })
  @ApiOkData(UpdatePreferencesDto)
  @Get('preferences')
  getPreferences(@CurrentUser('id') userId: string) {
    return this.notifications.getPreferences(userId);
  }

  @ApiOperation({ summary: "Sozlamalarni yangilash (turlarni o'chirish/yoqish)" })
  @ApiOkData(UpdatePreferencesDto)
  @Put('preferences')
  @ResponseMessage('common.updated')
  updatePreferences(@CurrentUser('id') userId: string, @Body() dto: UpdatePreferencesDto) {
    return this.notifications.updatePreferences(userId, dto);
  }

  @ApiOperation({
    summary: 'Admin: hammaga bildirishnoma yuborish (push + in-app)',
    description: "Og'ir ish — navbatga qo'yiladi va background'da yuboriladi.",
  })
  @ApiOkData(undefined, { description: "Navbatga qo'yildi (data: null)" })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post('broadcast')
  @ResponseMessage('common.ok')
  async broadcast(@Body() dto: BroadcastDto) {
    await this.notifications.broadcast(dto);
    return null;
  }
}
