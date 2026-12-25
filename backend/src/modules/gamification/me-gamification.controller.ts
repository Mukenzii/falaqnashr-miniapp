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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators';
import { ApiOkData } from '@common/swagger';
import { ActivityStatsService } from './activity-stats.service';
import { BadgesService } from './badges.service';
import { RewardsService } from './rewards.service';
import { YearlyChallengeService } from './yearly-challenge.service';
import { CelebrationsService } from './celebrations.service';
import { AckCelebrationsDto, CelebrationDto } from './dto/celebration.dto';
import { BadgesDto } from './dto/badge.dto';
import { ClaimRewardDto } from './dto/claim.dto';
import { GiftResultDto } from './dto/gift.dto';
import { InventoryItemDto, RewardsDto } from './dto/reward.dto';
import { YearlyChallengeDto } from './dto/yearly-challenge.dto';
import { GamificationViewDto } from './dto/gamification-view.dto';
import { GoalSettingsDto, UpdateGoalDto } from './dto/goal.dto';
import { StatsDto, StatsQueryDto } from './dto/stats.dto';
import {
  StreakCalendarDto,
  StreakCalendarQueryDto,
  StreakHistoryQueryDto,
  StreakSpanDto,
  YearlyChallengeQueryDto,
} from './dto/streak.dto';
import { GamificationStateService } from './gamification-state.service';
import { GamificationViewService } from './gamification-view.service';
import { StreakReadService } from './streak-read.service';

/** Foydalanuvchining gamifikatsiya holati, sozlamalari va bayramlari (§3.2–§3.4, §3.8, §3.10). */
@ApiTags('gamification')
@ApiBearerAuth('access-token')
@Controller('me')
export class MeGamificationController {
  constructor(
    private readonly state: GamificationStateService,
    private readonly celebrations: CelebrationsService,
    private readonly view: GamificationViewService,
    private readonly streak: StreakReadService,
    private readonly stats: ActivityStatsService,
    private readonly badges: BadgesService,
    private readonly rewards: RewardsService,
    private readonly yearly: YearlyChallengeService,
  ) {}

  @ApiOperation({
    summary: 'Gamifikatsiya xulosasi',
    description:
      'Bitta so‘rovda Asosiy (kunlik maqsad vidjeti), Profil (daraja kartasi) va Yutuqlar ' +
      'sarlavhasi uchun kerak bo‘lgan hamma narsa. Kun yopilishi va yong‘oq berish ' +
      'heartbeat‘da bo‘ladi, shuning uchun seriya hali yopilmagan kunlarni hisobga olib ' +
      'ko‘rsatiladi (natija saqlanmaydi).',
  })
  @ApiOkData(GamificationViewDto)
  @Get('gamification')
  overview(@CurrentUser('id') userId: string) {
    return this.view.overview(userId);
  }

  @ApiOperation({
    summary: 'Nishonlar',
    description:
      'Element **to‘liq** keladi — ilova katalogni `app-config.badges` bilan birlashtirmaydi. ' +
      'Yashirin nishon faqat ochilgandan keyin ro‘yxatga tushadi. Endpoint hech narsa ' +
      'ochmaydi: ochilish server hodisalarida (heartbeat yakunida) tekshiriladi.',
  })
  @ApiOkData(BadgesDto)
  @Get('badges')
  badgeList(@CurrentUser('id') userId: string) {
    return this.badges.view(userId);
  }

  @ApiOperation({
    summary: 'Sovg‘alar',
    description:
      'Sovg‘alar yo‘li, seriya sovg‘alari, inventar va ochilmagan qutilar. Endpoint hech ' +
      'narsa bermaydi: chegaradan o‘tgan, lekin hali berilmagan qadam `READY` bo‘lib ' +
      'ko‘rinadi va keyingi faollikda beriladi.',
  })
  @ApiOkData(RewardsDto)
  @Get('rewards')
  rewardList(@CurrentUser('id') userId: string) {
    return this.rewards.view(userId);
  }

  @ApiOperation({
    summary: 'Sovg‘ani faollashtirish',
    description:
      'Obuna sovg‘asida kunlar darhol qo‘shiladi: mavjud obuna sovg‘a formatlarini qamrasa ' +
      'oxiriga, aks holda darhol boshlanadi va ikkalasi birga amal qiladi. Takroriy bosish ' +
      'xato bermaydi.',
  })
  @ApiOkData(InventoryItemDto)
  @HttpCode(HttpStatus.OK)
  @Post('rewards/:id/activate')
  activateReward(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.rewards.activate(userId, id);
  }

  @ApiOperation({
    summary: 'Jismoniy sovg‘ani so‘rash',
    description:
      'Tana ixtiyoriy — manzil formasi yo‘q: operator akkaunt telefoni (bo‘lmasa email) ' +
      'orqali bog‘lanadi. So‘rov idempotent.',
  })
  @ApiOkData(InventoryItemDto)
  @HttpCode(HttpStatus.OK)
  @Post('rewards/:id/claim')
  claimReward(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ClaimRewardDto,
  ) {
    // `undefined` maydonlar ham nusxalanadi (`useDefineForClassFields`),
    // ya'ni bo'sh tana ham `{}` emas, to'rtta `undefined` li
    // obyekt beradi — filtrlanmasa har `claim` bo'sh `shipping`
    // yozib ketardi.
    return this.rewards.claim(userId, id, compact(dto));
  }

  @ApiOperation({
    summary: 'Sovg‘a qutisini ochish',
    description:
      'Natija **ochish paytida** aniqlanadi va saqlanadi: qayta ochishda o‘zgarmaydi. ' +
      'Arxivlangan va zaxirasi tugagan sovg‘alar tarkibdan chiqariladi; hech narsa ' +
      'qolmasa `409`.',
  })
  @ApiOkData(GiftResultDto)
  @HttpCode(HttpStatus.OK)
  @Post('gifts/:id/open')
  openGift(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.rewards.openGift(userId, id);
  }

  @ApiOperation({
    summary: 'Seriya kalendari',
    description:
      '`firstMonth` **har doim** qaytadi — undan oldingi oy so‘ralmaydi (bo‘sh `days` keladi). ' +
      '`days` da faqat faollik bo‘lgan o‘tgan kunlar va bugun bo‘ladi.',
  })
  @ApiOkData(StreakCalendarDto)
  @Get('streak/calendar')
  calendar(@CurrentUser('id') userId: string, @Query() query: StreakCalendarQueryDto) {
    return this.streak.calendar(userId, query.month);
  }

  @ApiOperation({
    summary: 'Oldingi seriyalar',
    description:
      'Faqat **tugagan** seriyalar (joriysi kirmaydi), `days ≥ 2`, uzunligi bo‘yicha ' +
      'kamayish tartibida.',
  })
  @ApiOkData(StreakSpanDto, { isArray: true })
  @Get('streak/history')
  spans(@CurrentUser('id') userId: string, @Query() query: StreakHistoryQueryDto) {
    return this.streak.spans(userId, query.limit!);
  }

  @ApiOperation({
    summary: 'Yillik marafon',
    description:
      'Maqsad hammaga bir xil (Q10) — `PUT` yo‘q. Tugatilgan kitoblar yong‘oq ledgeridan ' +
      'sanaladi, ya’ni foiz va vaqt ulushi shartidan o‘tganlari.',
  })
  @ApiOkData(YearlyChallengeDto)
  @Get('challenges/yearly')
  yearlyChallenge(@CurrentUser('id') userId: string, @Query() query: YearlyChallengeQueryDto) {
    return this.yearly.view(userId, query.year);
  }

  @ApiOperation({
    summary: 'Statistika grafigi',
    description:
      'Davrlar **sirpanuvchi**: `week` — so‘nggi 7 kun, `month` — so‘nggi 30 kun, `year` — ' +
      'so‘nggi 12 oy. `year` ustunida `minutes` emas, `avgMinutesPerDay` keladi.',
  })
  @ApiOkData(StatsDto)
  @Get('stats')
  periodStats(@CurrentUser('id') userId: string, @Query() query: StatsQueryDto) {
    return this.stats.stats(userId, query.period!, query.anchor);
  }

  @ApiOperation({
    summary: 'Kunlik maqsad va eslatma',
    description:
      'So‘rov tanani to‘liq almashtiradi. `minutes` `app-config.goal.options` ichidan bo‘lishi ' +
      'shart. O‘zgarish **har doim ertangi o‘qish kunidan** kuchga kiradi — bugungi seriya ' +
      'buzilmaydi. Bugungi maqsadga teng qiymat kutilayotgan o‘zgarishni bekor qiladi.',
  })
  @ApiOkData(GoalSettingsDto)
  @Put('goal')
  updateGoal(@CurrentUser('id') userId: string, @Body() dto: UpdateGoalDto) {
    return this.state.setGoal(userId, dto);
  }

  @ApiOperation({
    summary: 'Ko‘rsatilmagan bayram hodisalari',
    description:
      'Ilova o‘chib qolgan yoki oflayn bo‘lgan bo‘lsa shu yerdan oladi. MODAL‘lar ' +
      '`priority` bo‘yicha ketma-ket ko‘rsatiladi.',
  })
  @ApiOkData(CelebrationDto, { isArray: true })
  @Get('celebrations')
  pending(@CurrentUser('id') userId: string) {
    return this.celebrations.pending(userId);
  }

  @ApiOperation({
    summary: 'Bayram hodisalarini ko‘rsatilgan deb belgilash',
    description: 'Ack qilingani na sessiya javobida, na `GET /me/celebrations` da qayta kelmaydi.',
  })
  // 204 emas, 200 + `data: null`: loyihadagi barcha javoblar
  // `TransformInterceptor` o'ramida keladi, 204 da esa Express
  // tanani olib tashlaydi va o'ramni kutgan klient bo'sh javob olardi.
  @ApiOkData()
  @HttpCode(HttpStatus.OK)
  @Post('celebrations/ack')
  async ack(@CurrentUser('id') userId: string, @Body() dto: AckCelebrationsDto) {
    await this.celebrations.ack(userId, dto.ids);
    return null;
  }
}

/** Faqat berilgan maydonlar — `undefined` lar tushiriladi. */
function compact(dto: ClaimRewardDto): Record<string, unknown> {
  return Object.fromEntries(Object.entries(dto).filter(([, value]) => value !== undefined));
}
