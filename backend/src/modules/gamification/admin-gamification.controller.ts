import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { requestContext } from '@modules/audit/audit.service';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { AdminGamificationService } from './admin-gamification.service';
import {
  AdjustAcornsDto,
  AdjustResultDto,
  AdminGamificationDto,
  AdminBadgeStateDto,
  AdminLedgerFilterDto,
  AdminSessionDto,
  AdminSessionFilterDto,
  AdminStreakDto,
  DismissSessionDto,
  GrantFreezesDto,
  RevokeSessionDto,
  RevokeSessionResultDto,
  SetBadgeDto,
  SetStreakDto,
  LeaderboardBanDto,
  LeaderboardBanViewDto,
  SetWatchDto,
} from './dto/admin-gamification.dto';

/**
 * Operator uchun gamifikatsiya kartasi (moderation.md §2).
 *
 * `ADMIN` va `SUPER_ADMIN`: balansga ta'sir qiluvchi amal faqat
 * shu yerda va har doim sabab bilan.
 */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/users/:id')
export class AdminGamificationController {
  constructor(private readonly admin: AdminGamificationService) {}

  @ApiOperation({
    summary: 'Foydalanuvchining gamifikatsiya kartasi',
    description:
      'Yong‘oq, daraja, seriya, maqsad, nishonlar (yopiqlari progress bilan). Reyting ' +
      'chetlatishi va anti-cheat kuzatuvi o‘z bosqichlarida qo‘shiladi.',
  })
  @ApiOkData(AdminGamificationDto)
  @Get('gamification')
  @ResponseMessage('common.ok')
  card(@Param('id', ParseUUIDPipe) userId: string) {
    return this.admin.card(userId);
  }

  @ApiOperation({
    summary: 'Yong‘oq ledgeri',
    description: 'Eng yangisi birinchi. `ruleCode` bilan bitta qoida bo‘yicha filtrlanadi.',
  })
  @Get('acorns/ledger')
  @ResponseMessage('common.ok')
  ledger(@Param('id', ParseUUIDPipe) userId: string, @Query() filter: AdminLedgerFilterDto) {
    return this.admin.ledgerPage(userId, filter);
  }

  @ApiOperation({
    summary: 'Yong‘oqni qo‘lda tuzatish',
    description:
      'Sabab **majburiy**. Natija manfiy bo‘lsa `400`. `ADMIN_ADJUSTMENT` reytingga hech ' +
      'qachon kirmaydi (Q4). `requestId` takroriy bosishdan himoya qiladi — takror kelsa ' +
      'yangi yozuv qo‘shilmaydi va birinchi natija qaytadi.',
  })
  @ApiOkData(AdjustResultDto)
  @HttpCode(HttpStatus.OK)
  @Post('acorns/adjust')
  @ResponseMessage('common.ok')
  adjust(
    @Param('id', ParseUUIDPipe) userId: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: AdjustAcornsDto,
    @Req() req: Request,
  ) {
    return this.admin.adjust(userId, adminId, dto, requestContext(req));
  }

  @ApiOperation({
    summary: 'Seriyani qo‘lda o‘rnatish',
    description:
      'Texnik nosozlikni tiklash uchun. `best` kamaymaydi. Oxirgi hisoblangan kun kechagi ' +
      'kunga qo‘yiladi — bugun o‘qisa seriya o‘sishi, oradagi kunlar esa uzmasligi uchun.',
  })
  @ApiOkData(AdminStreakDto)
  @Put('streak')
  @ResponseMessage('common.ok')
  setStreak(
    @Param('id', ParseUUIDPipe) userId: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: SetStreakDto,
    @Req() req: Request,
  ) {
    return this.admin.setStreak(userId, adminId, dto, requestContext(req));
  }

  @ApiOperation({
    summary: 'Muzlatgich berish',
    description: 'Chegara barcha manbalarga tegishli (Q8): oshib ketsa `400`.',
  })
  @ApiOkData(AdminStreakDto)
  @HttpCode(HttpStatus.OK)
  @Post('streak/freezes')
  @ResponseMessage('common.ok')
  grantFreezes(
    @Param('id', ParseUUIDPipe) userId: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: GrantFreezesDto,
    @Req() req: Request,
  ) {
    return this.admin.grantFreezes(userId, adminId, dto, requestContext(req));
  }

  @ApiOperation({
    summary: 'Nishonni qo‘lda berish yoki olib qo‘yish',
    description:
      'Nishonning `rewardAcorns` i **avtomatik berilmaydi** — kerak bo‘lsa alohida ' +
      'tuzatish orqali. Olib qo‘yilganda avval berilgan yong‘oq qaytarilmaydi. ' +
      'Qo‘lda berilgan nishon keyinchalik qoida bo‘yicha ochilishini to‘sadi, ya’ni ' +
      'foydalanuvchi shartni halol bajarganda mukofot olmaydi.',
  })
  @ApiOkData(AdminBadgeStateDto)
  @Put('badges/:code')
  @ResponseMessage('common.ok')
  setBadge(
    @Param('id', ParseUUIDPipe) userId: string,
    @Param('code') code: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: SetBadgeDto,
    @Req() req: Request,
  ) {
    return this.admin.setBadge(userId, adminId, code, dto, requestContext(req));
  }

  @ApiOperation({
    summary: 'Reytingdan chetlatish',
    description:
      'Global va do‘stlar reytingi **alohida**; ikkalasi `false` bo‘lsa cheklov olinadi va ' +
      'javob `null` bo‘ladi (sabab baribir majburiy). `until` — `YYYY-MM-DD`, shu o‘qish kuni ' +
      'oxirigacha; muddat tugagach cheklov avtomatik yechiladi. Yong‘oq va ochko saqlanadi: ' +
      'foydalanuvchi faqat ro‘yxatlarda ko‘rinmaydi va sovrin g‘oliblari hisobiga kirmaydi.',
  })
  @ApiOkData(LeaderboardBanViewDto, { description: 'Cheklov olingan bo‘lsa `data: null`' })
  @Put('leaderboard-ban')
  @ResponseMessage('common.ok')
  setLeaderboardBan(
    @Param('id', ParseUUIDPipe) userId: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: LeaderboardBanDto,
    @Req() req: Request,
  ) {
    return this.admin.setLeaderboardBan(userId, adminId, dto, requestContext(req));
  }

  @ApiOperation({
    summary: 'Anti-cheat kuzatuvi',
    description:
      'Foydalanuvchiga **ko‘rinmaydi** va hech narsani cheklamaydi — faqat operator ' +
      'ro‘yxati uchun belgi.',
  })
  @ApiOkData()
  @Put('watch')
  @ResponseMessage('common.ok')
  setWatch(
    @Param('id', ParseUUIDPipe) userId: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: SetWatchDto,
    @Req() req: Request,
  ) {
    return this.admin.setWatch(userId, adminId, dto, requestContext(req));
  }
}

/**
 * Anti-cheat amallari (moderation.md §3).
 *
 * Alohida kontroller: yo'l `users/:id` ostida emas, sessiya
 * bo'yicha.
 */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/activity/sessions')
export class AdminAntiCheatController {
  constructor(private readonly admin: AdminGamificationService) {}

  @ApiOperation({
    summary: 'Bayroqli sessiyalar ro‘yxati',
    description:
      'Anti-cheat sahifasi. Standart filtr — `reviewStatus=OPEN` va `flagged=true` ' +
      'panel tomonidan yuboriladi. Qidiruv ism yoki telefon bo‘yicha (telefon ' +
      'bo‘shliqlarsiz solishtiriladi). Tartib — `startedAt DESC`.',
  })
  @ApiOkPaginated(AdminSessionDto)
  @Get()
  list(@Query() filter: AdminSessionFilterDto) {
    return this.admin.listSessions(filter);
  }

  @ApiOperation({
    summary: 'Bitta sessiya',
    description:
      '`heartbeats` hozircha **har doim bo‘sh**: loyihada har oraliqni saqlaydigan ' +
      'jadval yo‘q (issiq yo‘lga har 60 soniyada qator qo‘shish — alohida qaror). ' +
      'Panel bunday holatda "ma’lumot saqlanmagan" deydi.',
  })
  @ApiOkData(AdminSessionDto)
  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.sessionDetail(id);
  }

  @ApiOperation({
    summary: 'Normal deb belgilash',
    description:
      'Bayroq chiqqan, lekin sessiya haqiqiy. Yong‘oqlarga tegilmaydi. ' +
      'Faqat `OPEN` holatdan o‘tadi.',
  })
  @ApiOkData(AdminSessionDto)
  @HttpCode(HttpStatus.OK)
  @Post(':id/dismiss')
  @ResponseMessage('common.ok')
  dismiss(
    @Param('id', ParseUUIDPipe) sessionId: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: DismissSessionDto,
    @Req() req: Request,
  ) {
    return this.admin.dismissSession(sessionId, adminId, dto.reason, requestContext(req));
  }

  @ApiOperation({
    summary: 'Sessiya yong‘og‘ini bekor qilish',
    description:
      'Har ledger yozuvi teskari yozuv bilan qaytariladi, daraja qayta hisoblanadi va ' +
      'kitob tugatish hisobidan ham chiqadi. Idempotent: ikki marta bekor qilinsa yong‘oq ' +
      'ikki baravar yechilmaydi, lekin **takroriy so‘rov `400`** qaytaradi ' +
      '(`session_already_confirmed`) — holat allaqachon `CONFIRMED`. **Kunlik faollik ' +
      'qaytarilmaydi:** seriya kuni va umumiy daqiqalar saqlanib qoladi. ' +
      '`leaderboardBan` va `watchUser` berilsa — ular ham bajariladi va jurnalda ' +
      'alohida qaror bo‘lib ko‘rinadi.',
  })
  @ApiOkData(RevokeSessionResultDto)
  @HttpCode(HttpStatus.OK)
  @Post(':id/revoke')
  @ResponseMessage('common.ok')
  revoke(
    @Param('id', ParseUUIDPipe) sessionId: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: RevokeSessionDto,
    @Req() req: Request,
  ) {
    return this.admin.revokeSession(sessionId, adminId, dto, requestContext(req));
  }
}
