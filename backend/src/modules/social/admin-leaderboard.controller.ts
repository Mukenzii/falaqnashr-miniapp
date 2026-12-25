import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PaginatedResult } from '@common/dto';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { Request } from 'express';
import { requestContext } from '@modules/audit/audit.service';
import { AdminLeaderboardService } from './admin-leaderboard.service';
import {
  AdminPeriodDto,
  AdminPeriodFilterDto,
  AdminWinnerDto,
  AdminWinnerFilterDto,
  AnnounceDto,
  AnnounceResultDto,
  ApproveWinnerDto,
  WinnerReasonDto,
} from './dto/admin-leaderboard.dto';
import { LeaderboardAwardService } from './leaderboard-award.service';
import { AdminLeaderboardItemDto, AdminLeaderboardQueryDto } from './dto/leaderboard.dto';
import { LeaderboardService } from './leaderboard.service';
import { LeaderboardPeriod } from './period-key';

/** Joriy global reyting — faqat o'qish (social.md §7). */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/leaderboards')
export class AdminLeaderboardController {
  constructor(private readonly leaderboards: LeaderboardService) {}

  @ApiOperation({
    summary: 'Joriy global reyting',
    description:
      'Tartib va tarkib **ilovadagi bilan bir xil**: `HIDDEN`, chetlatilganlar va ' +
      '`minMinutesToAppear` dan kamlar chiqmaydi. `displayName` — boshqalar ko‘radigan ism; ' +
      '`fullName`, `phone` va `flags` faqat admin uchun. FRIENDS nisbiy, shuning uchun bu ' +
      'yerda yo‘q.',
  })
  @ApiOkPaginated(AdminLeaderboardItemDto)
  @Get('current')
  @ResponseMessage('common.ok')
  async current(@Query() query: AdminLeaderboardQueryDto) {
    const result = await this.leaderboards.adminCurrent(query.period as LeaderboardPeriod, {
      page: query.page,
      limit: query.limit,
      skip: query.skip,
      search: query.search,
    });

    const paginated = new PaginatedResult(
      result.items,
      result.participants,
      query.page,
      query.limit,
    );
    return {
      period: query.period,
      periodKey: result.range.periodKey,
      startsAt: result.range.startsAt,
      endsAt: result.range.endsAt,
      participants: result.participants,
      ...paginated,
    };
  }
}

/** Davrlar va g'oliblarni ko'rib chiqish (social.md §8). */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin')
export class AdminLeaderboardReviewController {
  constructor(
    private readonly review: AdminLeaderboardService,
    private readonly awards: LeaderboardAwardService,
  ) {}

  @ApiOperation({
    summary: 'Yopilgan reyting davrlari',
    description:
      '`tiers` — davr yopilgandagi sovrin jadvalining render qilingan **nusxasi**: shablon ' +
      'keyin o‘zgarsa ham g‘olib o‘sha paytdagi va’da bo‘yicha oladi. `counts.flaggedPending` ' +
      '— signali bor va hali qaror qabul qilinmagan nomzodlar.',
  })
  @ApiOkPaginated(AdminPeriodDto)
  @Get('leaderboard-periods')
  @ResponseMessage('common.ok')
  periods(@Query() filter: AdminPeriodFilterDto) {
    return this.review.periodList(filter);
  }

  @ApiOperation({
    summary: "G'olib nomzodlari",
    description:
      '`rank` — rad etilganlarsiz **qayta raqamlangan** o‘rin (rad etilganda `null`); ' +
      '`snapshotRank` — muzlatilgan o‘rin, o‘zgarmaydi. Faollik ko‘rsatkichlari **shu davr** ' +
      'bo‘yicha. Rad etilganda o‘rniga snapshotdan keyingi ishtirokchi qo‘shiladi.',
  })
  @ApiOkPaginated(AdminWinnerDto)
  @Get('leaderboard-periods/:id/winners')
  @ResponseMessage('common.ok')
  winners(@Param('id', ParseUUIDPipe) id: string, @Query() filter: AdminWinnerFilterDto) {
    return this.review.winnerList(id, filter);
  }

  @ApiOperation({
    summary: "G'olibni tasdiqlash",
    description:
      'Faqat `IN_REVIEW` davrda va `PENDING` nomzod uchun. **Signal bo‘lsa izoh majburiy** ' +
      '(≥ 5 belgi): operator nega shubhali g‘olibni o‘tkazganini yozib qoldirishi kerak.',
  })
  @ApiOkData(AdminWinnerDto)
  @Post('leaderboard-winners/:id/approve')
  @ResponseMessage('common.ok')
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: ApproveWinnerDto,
    @Req() req: Request,
  ) {
    return this.review.approve(id, adminId, dto.note, requestContext(req));
  }

  @ApiOperation({
    summary: "G'olibni rad etish",
    description:
      'O‘rinlar qayta hisoblanadi va pastdagilar bir o‘ringa ko‘tariladi; bo‘shagan joyga ' +
      'snapshotdan keyingi ishtirokchi nomzod sifatida qo‘shiladi. Foydalanuvchiga xabar ' +
      'yuborilmaydi — butunlay chetlatish alohida amal.',
  })
  @ApiOkData(AdminWinnerDto)
  @Post('leaderboard-winners/:id/reject')
  @ResponseMessage('common.ok')
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: WinnerReasonDto,
    @Req() req: Request,
  ) {
    return this.review.reject(id, adminId, dto.reason, requestContext(req));
  }

  @ApiOperation({
    summary: 'Qarorni bekor qilish',
    description: 'Nomzod yana `PENDING` bo‘ladi; rad etilgan bo‘lsa o‘rinlar qayta hisoblanadi.',
  })
  @ApiOkData(AdminWinnerDto)
  @Post('leaderboard-winners/:id/reset')
  @ResponseMessage('common.ok')
  reset(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: WinnerReasonDto,
    @Req() req: Request,
  ) {
    return this.review.reset(id, adminId, dto.reason, requestContext(req));
  }

  @ApiOperation({
    summary: "G'oliblarni e'lon qilish",
    description:
      '`approvePending: true` (standart) — qolgan `PENDING` nomzodlar tasdiqlanadi. ' +
      'Har tasdiqlangan g‘olibga sovrin yoziladi, nishon · ramka · bonus yong‘oq ' +
      '**darhol** beriladi, obuna va jismoniy sovg‘a esa foydalanuvchi "Sovg‘ani olish" ' +
      'bosganda.\n\n' +
      '**400** holatlari: signalli `PENDING` nomzod bor (avval alohida qaror kerak); ' +
      '`approvePending: false` da sovrinli o‘rinni egallab turgan `PENDING` nomzod bor ' +
      '(e‘londan keyin unga qaror qabul qilib bo‘lmaydi, ya‘ni sovrin abadiy berilmay ' +
      'qolardi); davr `IN_REVIEW` emas; nomzod umuman yo‘q.\n\n' +
      'Hammasi bitta tranzaksiyada — yarim e‘lon qilingan davr qo‘lda tuzatib ' +
      'bo‘lmaydigan holat bo‘lardi.',
  })
  @ApiOkData(AnnounceResultDto)
  @Post('leaderboard-periods/:id/announce')
  @ResponseMessage('common.ok')
  announce(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
    @Body() dto: AnnounceDto,
  ) {
    return this.awards.announce(id, adminId, dto.approvePending ?? true);
  }
}
