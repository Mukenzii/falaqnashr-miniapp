import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators';
import { ActivitySessionService } from './activity-session.service';
import {
  CreateActivitySessionDto,
  EndActivitySessionDto,
  HeartbeatDto,
} from './dto/activity-session.dto';
import { ActivityBatchDto, ActivityBatchResultDto } from './dto/activity-batch.dto';

/**
 * O'qish/tinglash sessiyalari (BACKEND_API.md §4.2).
 *
 * Barcha hisob-kitob serverda: ilova yuborgan `acorns`, `minutes`,
 * `goalReached` kabi qiymatlar qabul qilinmaydi (§4.1).
 */
@ApiTags('activity')
@ApiBearerAuth('access-token')
@Controller('activity/sessions')
export class ActivityController {
  constructor(private readonly sessions: ActivitySessionService) {}

  @ApiOperation({
    summary: 'Sessiya ochish',
    description:
      '`clientSessionId` bo‘yicha idempotent — takroriy so‘rov o‘sha `sessionId` ni qaytaradi. ' +
      'Kitobga kirish huquqi tekshiriladi: preview sessiyasi hisoblanmaydi.',
  })
  @Post()
  create(@CurrentUser('id') userId: string, @Body() dto: CreateActivitySessionDto) {
    return this.sessions.create(userId, dto);
  }

  @ApiOperation({
    summary: 'Heartbeat (har 30–60 s)',
    description:
      'Oraliq anti-cheat filtridan o‘tadi va `acceptedSeconds` qaytadi. ' +
      'Takroriy `seq` yoki rate limit (1/20 s) xato emas: `acceptedSeconds: 0` bilan ' +
      'joriy yig‘indi qaytadi — V2ReaderEnd oynasi shu javobdan to‘ladi.',
  })
  @Post(':sessionId/heartbeat')
  heartbeat(
    @CurrentUser('id') userId: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: HeartbeatDto,
  ) {
    return this.sessions.heartbeat(userId, sessionId, dto);
  }

  @ApiOperation({
    summary: 'Oflayn navbat',
    description:
      'Tarmoqsiz paytda yig‘ilgan sessiya, heartbeat va `end` larni bitta so‘rovda ' +
      'qayta o‘ynaydi (§4.6). Jonli oqimdagi barcha qoidalar amal qiladi; oraliq ' +
      '`antiCheat.maxOfflineBackfillDays` (standart **3 kun**) gacha eski bo‘lishi ' +
      'mumkin — bu `maxOfflineEventAgeDays` dan alohida va qattiqroq chegara. ' +
      'Bitta sessiyaning xatosi qolganlarini to‘xtatmaydi — har biri `results[]` da ' +
      'o‘z holatini oladi: `ACCEPTED`, `PARTIAL`, `DUPLICATE` (allaqachon ' +
      'hisoblangan), `REJECTED` (navbatdan o‘chirilsin) yoki `RETRY` (vaqtinchalik ' +
      'server nosozligi — navbatda qolsin). So‘rov tanasi 1 MB dan oshmasin: ' +
      'kattaroq navbat bir nechta so‘rovga bo‘linadi.',
  })
  @ApiOkResponse({ type: ActivityBatchResultDto })
  @Post('batch')
  batch(@CurrentUser('id') userId: string, @Body() dto: ActivityBatchDto) {
    return this.sessions.batch(userId, dto);
  }

  @ApiOperation({
    summary: 'Sessiyani yopish',
    description:
      'Faqat reader/pleyer yopilganda. Kech kelgan `end` idempotent. ' +
      '`end` umuman kelmasa, server sessiyani `sessionIdleTimeoutSec` dan keyin o‘zi yopadi.',
  })
  @Post(':sessionId/end')
  end(
    @CurrentUser('id') userId: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: EndActivitySessionDto,
  ) {
    return this.sessions.end(userId, sessionId, dto);
  }
}
