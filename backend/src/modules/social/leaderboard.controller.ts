import { Controller, Get, NotFoundException, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators';
import { ApiOkData } from '@common/swagger';
import {
  LeaderboardDto,
  LeaderboardQueryDto,
  PrizeTableDto,
  PrizesQueryDto,
} from './dto/leaderboard.dto';
import { LeaderboardService } from './leaderboard.service';
import { PrizesService } from './prizes.service';
import { LeaderboardScope } from './leaderboard-settings';
import { LeaderboardPeriod } from './period-key';

/** Reytinglar (BACKEND_API.md §3.14). */
@ApiTags('social')
@ApiBearerAuth('access-token')
@Controller('leaderboards')
export class LeaderboardController {
  constructor(
    private readonly leaderboards: LeaderboardService,
    private readonly prizes: PrizesService,
  ) {}

  @ApiOperation({
    summary: 'Reyting',
    description:
      'Ochko — davrda yig‘ilgan, `countsForLeaderboard = true` bo‘lgan yong‘oq (faqat faollik: ' +
      'o‘qish daqiqalari, bob/kitob tugatish, kunlik maqsad, seriya). Davr Toshkent vaqti ' +
      'bilan 03:00 da almashadi.\n\n' +
      'Turi adminda o‘chirilgan bo‘lsa ham **200** qaytadi (bo‘sh `items`, `prizeBanner: null`).\n\n' +
      '`limit` berilganda, so‘rovchi top N ichida bo‘lmasa, oxirgi qator uning o‘z qatori bilan ' +
      'almashtiriladi. `me` har doim qaytadi; ro‘yxatga kirmasa (`HIDDEN`, chetlatilgan yoki ' +
      '`minMinutesToAppear` ga yetmagan) `rank: null`, ochko baribir beriladi.\n\n' +
      "Do'stlar reytingida **hamma do'st** bo'ladi — ochko yig'magani ham (`points: 0`, " +
      "ro'yxat oxirida, `rank` bilan). `participants` ham shularni sanaydi; sovrin " +
      'shartidagi ishtirokchi esa boshqa hisob (`autoAward.minMinutes`).',
  })
  @ApiOkData(LeaderboardDto)
  @Get()
  view(@CurrentUser('id') userId: string, @Query() query: LeaderboardQueryDto) {
    return this.leaderboards.view(userId, {
      scope: query.scope.toUpperCase() as LeaderboardScope,
      period: query.period.toUpperCase() as LeaderboardPeriod,
      periodKey: query.periodKey,
      limit: query.limit,
    });
  }

  @ApiOperation({
    summary: 'Sovrinlar va qoidalar',
    description:
      'Joriy davr uchun render qilingan sovrin jadvali (`{month}`, `{year}` to‘ldirilgan, ' +
      'har til o‘z oy nomi bilan). `scope` berilmasa: `week` → do‘stlar, `month`/`year` → ' +
      'global. Jadval o‘chiq yoki yo‘q bo‘lsa **404**.\n\n' +
      '`rankFrom`/`rankTo` — oddiy oraliq; `topN` — **kumulyativ** bosqich: 1..N o‘rindagi ' +
      'hammaga, oddiy oraliq sovrinlariga **qo‘shib** beriladi.',
  })
  @ApiOkData(PrizeTableDto)
  @Get('prizes')
  async prizeTable(@Query() query: PrizesQueryDto) {
    const table = await this.prizes.view(
      query.period.toUpperCase() as LeaderboardPeriod,
      query.scope?.toUpperCase() as LeaderboardScope | undefined,
    );
    if (!table) {
      throw new NotFoundException('social.prizes_not_found');
    }
    return table;
  }
}
