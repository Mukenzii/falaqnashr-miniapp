import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators';
import { PaginationDto } from '@common/dto';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { FriendDto } from './dto/friend.dto';
import { MyInviteDto, MyInviteRowDto, RedeemInviteDto, RedeemResultDto } from './dto/invite.dto';
import { AwardDto, AwardQueryDto, ClaimResultDto } from './dto/award.dto';
import { FriendsService } from './friends.service';
import { LeaderboardAwardService } from './leaderboard-award.service';
import { WrappedDto, WrappedQueryDto } from './dto/wrapped.dto';
import { WrappedService } from './wrapped.service';
import { InvitesService } from './invites.service';

/** Do'stlar va takliflar (BACKEND_API.md §3.13). */
@ApiTags('social')
@ApiBearerAuth('access-token')
@Controller()
export class MeSocialController {
  constructor(
    private readonly invites: InvitesService,
    private readonly friends: FriendsService,
    private readonly awards: LeaderboardAwardService,
    private readonly wrapped: WrappedService,
  ) {}

  @ApiOperation({
    summary: 'Taklif havolasi',
    description:
      'Foydalanuvchining **doimiy** kodi va ulashish matni. Kod har so‘rovda bir xil: ' +
      'bir marta ulashilgan havola keyin ham ishlashi kerak. `rewardAcorns` — ' +
      '`earnRules[INVITE].amount` (qoida nofaol bo‘lsa 0).',
  })
  @ApiOkData(MyInviteDto)
  @Post('me/invites')
  @HttpCode(HttpStatus.OK)
  myInvite(@CurrentUser('id') userId: string) {
    return this.invites.myInvite(userId);
  }

  @ApiOperation({
    summary: 'Mening takliflarim',
    description: 'Oxirgi 100 ta taklif, eng yangisi birinchi.',
  })
  @ApiOkData(MyInviteRowDto, { isArray: true })
  @Get('me/invites')
  listInvites(@CurrentUser('id') userId: string) {
    return this.invites.listMine(userId);
  }

  @ApiOperation({
    summary: 'Taklif kodini qabul qilish',
    description:
      'Ikki tomonlama do‘stlik yaratiladi. **Mukofot shu yerda berilmaydi** — do‘st ' +
      '`earnRules[INVITE].params.inviteeMinMinutes` daqiqa haqiqiy o‘qishni ' +
      'bajargandan keyin, taklifdan **keyingi** vaqt bo‘yicha hisoblanadi. ' +
      'Takroriy so‘rov o‘sha natijani qaytaradi.',
  })
  @ApiOkData(RedeemResultDto)
  @Post('invites/redeem')
  @HttpCode(HttpStatus.OK)
  redeem(@CurrentUser('id') userId: string, @Body() dto: RedeemInviteDto) {
    return this.invites.redeem(userId, dto.code);
  }

  @ApiOperation({ summary: "Do'stlar ro'yxati" })
  @ApiOkPaginated(FriendDto)
  @Get('me/friends')
  friendList(@CurrentUser('id') userId: string, @Query() query: PaginationDto) {
    return this.friends.list(userId, query);
  }

  @ApiOperation({
    summary: "Do'stlikni uzish",
    description: 'Ikki tomondan ham uziladi. Taklif yozuvi va berilgan yong‘oq o‘zgarmaydi.',
  })
  @Delete('me/friends/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeFriend(
    @CurrentUser('id') userId: string,
    @Param('userId', ParseUUIDPipe) friendId: string,
  ): Promise<void> {
    await this.friends.remove(userId, friendId);
  }

  @ApiOperation({
    summary: 'Reyting sovrinlarim',
    description:
      '`status=unclaimed` — faqat hali olinmaganlar. `rewards[]` — sovrin berilgan ' +
      'paytdagi **nusxa**: shablon keyin o‘zgarsa ham foydalanuvchi o‘ziga va’da ' +
      'qilingan narsani ko‘radi.',
  })
  @ApiOkData(AwardDto, { isArray: true })
  @Get('me/leaderboard-awards')
  myAwards(@CurrentUser('id') userId: string, @Query() query: AwardQueryDto) {
    return this.awards.listMine(userId, query.status === 'unclaimed');
  }

  @ApiOperation({
    summary: "Sovg'ani olish",
    description:
      'Bitta so‘rov award‘dagi **barcha** sovg‘alarni oladi: obuna darhol faollashadi ' +
      '(mavjud obunaga kunlar qo‘shiladi), jismoniy sovg‘a esa operator navbatiga ' +
      'tushadi — manzil formasi yo‘q, operator akkaunt telefoni orqali bog‘lanadi. ' +
      'So‘rov **idempotent**.',
  })
  @ApiOkData(ClaimResultDto)
  @Post('me/leaderboard-awards/:id/claim')
  @HttpCode(HttpStatus.OK)
  claimAward(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.awards.claim(userId, id);
  }

  @ApiOperation({
    summary: 'Yil yakuni (Wrapped)',
    description:
      '**Har doim 200** qaytaradi — 404 emas: ilova kirish nuqtasini doim ko‘rsatadi va ' +
      '`available` ni javobdan o‘qiydi. Oyna yopiq bo‘lsa yoki yillik faollik ' +
      '`minActivityMinutes` dan kam bo‘lsa, javobda faqat `available: false` va ' +
      '`availableFrom` bo‘ladi.\n\n' +
      'Statistika keshlanadi (dekabr oxiridagi cron oldindan hisoblaydi); matnlarni ' +
      'ilova o‘zi render qiladi — rasm ham ilovada chiziladi (Qaror Q17).',
  })
  @ApiOkData(WrappedDto)
  @Get('me/wrapped')
  wrappedView(@CurrentUser('id') userId: string, @Query() query: WrappedQueryDto) {
    return this.wrapped.view(userId, query.year);
  }
}
