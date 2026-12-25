import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData } from '@common/swagger';
import { NotificationsService } from './notifications.service';
import { AdminSendNotificationDto, AdminSendResultDto } from './dto/notification.dto';
import { GLOBAL_TEMPLATE_VARS, TEMPLATE_VARS, allowedVarsFor } from './template-vars';

/**
 * Adminning kengaytirilgan yuborishi
 * (`commerce-notifications-support.md` §8).
 *
 * Alohida kontroller, chunki yo'l boshqa prefiksda
 * (`/admin/notifications`), mavjud `POST /notifications/broadcast`
 * esa **o'zgarmaydi** va adminkada standart rejim bo'lib qoladi.
 */
@ApiTags('admin: notifications')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/notifications')
export class AdminNotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @ApiOperation({
    summary: "Shablon o'zgaruvchilari ro'yxati",
    description:
      "Har bir shablon kodi uchun **server to'ldiradigan** o'zgaruvchilar. Admin panel " +
      "matnni tekshirishda shundan foydalanadi: ro'yxatda yo'q o'zgaruvchi yozilsa, " +
      '`render` uni o\'z holicha qoldiradi va foydalanuvchi "{bookTitle}" degan qavslarni ' +
      "ko'radi. `vars: []` — bu shablonni **hech kim yubormaydi** (`NEW_BOOK`, " +
      "`NEW_AUDIO_EDITION`, `APP_UPDATE`): yangi kitob e'loni `POST /admin/notifications/send` " +
      "orqali ketadi va u matnni o'rniga qo'ymasdan yetkazadi, ya'ni matn tayyor bo'lishi kerak. " +
      '`global` — hamma render qilinadigan shablonda bor.',
  })
  @Get('template-vars')
  @ResponseMessage('common.ok')
  templateVars() {
    return {
      global: GLOBAL_TEMPLATE_VARS,
      templates: Object.keys(TEMPLATE_VARS)
        .sort()
        .map((code) => ({ code, vars: TEMPLATE_VARS[code], allowed: allowedVarsFor(code) })),
    };
  }

  @ApiOperation({
    summary: 'Kengaytirilgan bildirishnoma yuborish',
    description:
      "Segment bo'yicha tanlangan foydalanuvchilarga rasm, chiplar va tugmalar bilan " +
      "xabar yuboradi. Og'ir ish — navbatga qo'yiladi. `scheduledAt` berilsa o'sha " +
      'vaqtda yuboriladi. Jim soatlarda (`notificationTemplates.limits.quietHours`) ' +
      'in-app yozuv darhol yaratiladi, push esa oraliq tugagach yuboriladi. ' +
      "`deepLink` faqat `falaq:` yoki `https:` sxemasida bo'lishi mumkin.",
  })
  @ApiOkData(AdminSendResultDto)
  @Post('send')
  @ResponseMessage('notification.send_queued')
  send(@CurrentUser('id') adminId: string, @Body() dto: AdminSendNotificationDto) {
    // O'zgaruvchilar tekshiruvi `adminSend` ichida: u kitob
    // bazada borligini ham ko'radi (§7.3).
    return this.notifications.adminSend(dto, adminId);
  }
}
