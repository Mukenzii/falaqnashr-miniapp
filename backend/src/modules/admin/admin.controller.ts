import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Delete, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles, ResponseMessage } from '@common/decorators';
import { Role } from '@common/enums';
import { PaginationDto } from '@common/dto';
import { ApiOkData } from '@common/swagger';
import { UserDto } from '@modules/users/dto/user-response.dto';
import { AdminService } from './admin.service';
import { AdminDemographicsService } from './admin-demographics.service';
import { AdminAnalyticsService } from './admin-analytics.service';
import { AdminTopService } from './admin-top.service';
import { AdminReadersService } from './admin-readers.service';
import { TopReadersQueryDto, UserActivityQueryDto } from './dto/readers-query.dto';
import { AnalyticsRangeQueryDto, RetentionQueryDto } from './dto/analytics-query.dto';
import { DemographicsQueryDto } from './dto/demographics-query.dto';
import { TimeseriesQueryDto, TopBooksQueryDto, TopCategoriesQueryDto } from './dto/stats-query.dto';
import { GrantSubscriptionDto } from './dto/grant-subscription.dto';
import { AdminUsersFilterDto } from './dto/admin-users-filter.dto';
import { AdminSalesFilterDto } from './dto/admin-sales-filter.dto';
import { SubscriptionDto } from '@modules/subscriptions/dto/subscription.dto';

@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly demographics: AdminDemographicsService,
    private readonly analytics: AdminAnalyticsService,
    private readonly top: AdminTopService,
    private readonly readers: AdminReadersService,
  ) {}

  @ApiOperation({
    summary: "Dashboard ko'rsatkichlari (overview)",
    description:
      'Foydalanuvchilar, sotuvlar (davr summalari bilan), obunalar, kitoblar, ' +
      'kontent pipeline holati va engagement.',
  })
  @ApiOkData(undefined, {
    description: '{ users, sales, subscriptions, books, content, engagement }',
  })
  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @ApiOperation({
    summary: 'Trend grafiklari (time-series)',
    description:
      'metric: revenue | signups | subscriptions. interval: day | month. ' +
      'from/to — ISO sana (ixtiyoriy).',
  })
  @ApiOkData(undefined, { description: '[{ date, count, amount? }]' })
  @Get('stats/timeseries')
  timeseries(@Query() query: TimeseriesQueryDto) {
    return this.admin.timeseries(query);
  }

  @ApiOperation({
    summary: 'Top kitoblar',
    description:
      "by: engagement (standart — o'quvchilar) | minutes | completions | sales | rating | reads. " +
      "limit: 1–50. from/to — davr (YYYY-MM-DD, ixtiyoriy). Har qatorda barcha ko'rsatkichlar.",
  })
  @ApiOkData(undefined, {
    description:
      '[{ bookId, title, readers, minutes, completions, salesCount, revenue, avgRating, reviewCount }]',
  })
  @Get('stats/top-books')
  topBooks(@Query() query: TopBooksQueryDto) {
    return this.top.topBooks(query);
  }

  @ApiOperation({
    summary: 'Top kategoriyalar',
    description:
      'by: engagement (standart) | minutes | completions | sales | reads. from/to — davr (ixtiyoriy).',
  })
  @ApiOkData(undefined, {
    description: '[{ categoryId, name, readers, minutes, completions, salesCount, revenue }]',
  })
  @Get('stats/top-categories')
  topCategories(@Query() query: TopCategoriesQueryDto) {
    return this.top.topCategories(query);
  }

  @ApiOperation({
    summary: 'Taqsimotlar (katalog/kontent/qurilma/reyting/obuna)',
  })
  @ApiOkData(undefined, {
    description:
      '{ booksByStatus, booksByAccessType, editionsByFormat, devicesByPlatform, ratingDistribution, subscriptionsByPlan }',
  })
  @Get('stats/breakdown')
  breakdown() {
    return this.admin.breakdown();
  }

  @ApiOperation({
    summary: "Demografiya: yosh, jins, viloyat, qayerdan eshitgan (so'rovnoma, B12)",
    description:
      "Davrda ro'yxatdan o'tganlar bo'yicha. `source` — kampaniya kodi (`none` — " +
      'havolasiz). Javob berilmaganlar `unknown` kalitida, ulush maxraji — `total`.',
  })
  @ApiOkData(undefined, {
    description: '{ total, surveyed, ageGroups[], gender[], regions[], heardFrom[] }',
  })
  @Get('stats/demographics')
  demographicsReport(@Query() query: DemographicsQueryDto) {
    return this.demographics.report(query);
  }

  @ApiOperation({
    summary: 'Faol foydalanuvchilar: DAU / WAU / MAU (B14)',
    description:
      "Ilovani ochganlar (login/refresh) va alohida o'quvchilar (o'qish/tinglash). " +
      "Kunlar Toshkent vaqtida. `series` — davr bo'yicha kunlik (standart: oxirgi 30 kun).",
  })
  @ApiOkData(undefined, {
    description: '{ asOf, dau, dauYesterday, wau, mau, stickiness, readers, series[] }',
  })
  @Get('stats/active-users')
  activeUsers(@Query() query: AnalyticsRangeQueryDto) {
    return this.analytics.activeUsers(query);
  }

  @ApiOperation({
    summary: "Voronka: ro'yxat → birinchi kitob → sinov → to'lov (B15)",
    description:
      "Davrda ro'yxatdan o'tganlar (standart: oxirgi 30 kun). `rate` — ro'yxatga nisbatan.",
  })
  @ApiOkData(undefined, { description: '{ from, to, steps: [{ key, count, rate }] }' })
  @Get('stats/funnel')
  funnel(@Query() query: AnalyticsRangeQueryDto) {
    return this.analytics.funnel(query);
  }

  @ApiOperation({
    summary: 'Retention: 1, 7 va 30-kun (B16)',
    description:
      "Kogorta — ro'yxatdan o'tgan kun/hafta/oy (standart: hafta, oxirgi 12 hafta). " +
      "dN — aynan N-kuni ilovani ochganlar; maxraj — N-kuni to'liq o'tgan a'zolar.",
  })
  @ApiOkData(undefined, { description: '[{ cohort, size, d1, d7, d30 }]' })
  @Get('stats/retention')
  retention(@Query() query: RetentionQueryDto) {
    return this.analytics.retention(query);
  }

  @ApiOperation({
    summary: 'Churn: uzaytirganlar va ketganlar (B17)',
    description:
      'Oyma-oy: pulli obunasi shu oyda tugaganlar. Tugaganidan keyin 7 kun ichida yangi pulli ' +
      'davr — uzaytirdi; oyna ochiq — kutilmoqda (standart: oxirgi 6 oy).',
  })
  @ApiOkData(undefined, {
    description: '[{ month, ending, renewed, churned, pending, churnRate }]',
  })
  @Get('stats/churn')
  churn(@Query() query: AnalyticsRangeQueryDto) {
    return this.analytics.churn(query);
  }

  @ApiOperation({
    summary: "Top o'quvchilar (B18)",
    description:
      "Davr bo'yicha (standart: oxirgi 30 kun). by: minutes (standart) | books | days. " +
      "Daqiqa va kunlar — gamifikatsiya (anti-cheat'dan o'tgan), kitoblar — tugatilganlar.",
  })
  @ApiOkData(undefined, {
    description:
      '[{ userId, fullName, phone, minutes, booksFinished, readingDays, streakCurrent }]',
  })
  @Get('stats/top-readers')
  topReaders(@Query() query: TopReadersQueryDto) {
    return this.readers.topReaders(query);
  }

  @ApiOperation({
    summary: 'Foydalanuvchi kartasi: faollik (B18)',
    description:
      'Oxirgi kirish, daqiqalar (bugun/7/30/jami), seriya, kitoblar (boshlangan/tugatilgan), ' +
      "oxirgi kitoblar va kunlik grafik (`days`, standart 30). Yong'oq/nishonlar — " +
      '`GET /admin/users/:id/gamification`.',
  })
  @ApiOkData(undefined, {
    description:
      '{ lastActiveDay, appDays30, readingDays30, minutes, streak, books, recentBooks[], series[] }',
  })
  @Get('users/:userId/activity')
  userActivity(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Query() query: UserActivityQueryDto,
  ) {
    return this.readers.userActivity(userId, query);
  }

  @ApiOperation({ summary: "Foydalanuvchilar ro'yxati (kengaytirilgan filtrlar bilan)" })
  @ApiOkData(UserDto, { isArray: true })
  @Get('users')
  listUsers(@Query() filter: AdminUsersFilterDto) {
    return this.admin.listUsers(filter);
  }

  @ApiOperation({ summary: "Sotuvlar ro'yxati (PAID, sahifalangan)" })
  @ApiOkData(undefined, { description: 'Sahifalangan PAID xaridlar (yoki obunalar)' })
  @Get('sales')
  listSales(@Query() filter: AdminSalesFilterDto) {
    return this.admin.listSales(filter);
  }

  @ApiOperation({
    summary: "Foydalanuvchiga obuna biriktirish (to'lovsiz, admin grant)",
    description:
      "Tanlangan tarif darhol ACTIVE bo'lib biriktiriladi (to'lov yo'q). " +
      "Foydalanuvchida allaqachon faol obuna bo'lsa — 400.",
  })
  @Post('users/:userId/subscription')
  @ResponseMessage('common.created')
  grantSubscription(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: GrantSubscriptionDto,
  ) {
    return this.admin.grantSubscription(userId, dto.planId);
  }

  @ApiOperation({
    summary: 'Foydalanuvchining faol obunasini bekor qilish (admin revoke)',
    description: 'Foydalanuvchining faol obunasi darhol bekor qilinadi va muddati tugatiladi.',
  })
  @Delete('users/:userId/subscription')
  @ResponseMessage('common.deleted')
  cancelSubscription(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.admin.cancelSubscription(userId);
  }

  @ApiOperation({
    summary: "Foydalanuvchining obunalar tarixini ko'rish (admin)",
    description:
      'Foydalanuvchining barcha obunalari tarixi qaytariladi (ACTIVE, EXPIRED, CANCELLED).',
  })
  @Get('users/:userId/subscriptions')
  @ApiOkData(SubscriptionDto, { isArray: true })
  getUserSubscriptions(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.admin.getUserSubscriptions(userId);
  }
}
