import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser, ResponseMessage } from '@common/decorators';
import { ApiErrorResponseDto, ApiOkData } from '@common/swagger';
import { MAX_IMAGE_BYTES } from '@storage';
import { UsersService } from './users.service';
import { SurveyService } from './survey/survey.service';
import { SubmitSurveyDto } from './dto/submit-survey.dto';
import { User } from './entities/user.entity';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UserDto } from './dto/user-response.dto';

@ApiTags('users')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse({
  description: "Avtorizatsiyadan o'tilmagan",
  type: ApiErrorResponseDto,
})
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly config: ConfigService,
    private readonly survey: SurveyService,
  ) {}

  @ApiOperation({ summary: 'Joriy foydalanuvchi profili' })
  @ApiOkData(UserDto)
  @Get('me')
  @ResponseMessage('common.ok')
  async me(@CurrentUser('id') userId: string) {
    return this.meView(await this.usersService.findById(userId));
  }

  @ApiOperation({
    summary: "Profilni to'ldirish/yangilash (ism, email, reyting ko'rinishi)",
    description:
      "`leaderboardVisibility` — global reytingdagi ko'rinish (§3.14); " +
      '`regionCode` — ISO 3166-2:UZ kodi, `app-config.regions` ro‘yxatidan ' +
      '(noma‘lum kod `400`); qolgan maydonlar profilga yoziladi.',
  })
  @ApiOkData(UserDto, { description: 'Yangilangan profil' })
  @Patch('me')
  @ResponseMessage('auth.profile_updated')
  async updateMe(@CurrentUser('id') userId: string, @Body() dto: UpdateProfileDto) {
    const { leaderboardVisibility, ...profile } = dto;
    if (leaderboardVisibility) {
      await this.usersService.setLeaderboardVisibility(userId, leaderboardVisibility);
    }
    // Faqat reyting sozlamasi kelgan bo'lsa ham profil qaytadi:
    // ilova javobdan butun `UserDto` ni kutadi.
    return this.meView(await this.usersService.updateProfile(userId, profile));
  }

  @ApiOperation({
    summary: "Ro'yxatdan keyingi so'rovnoma (yosh, jins, viloyat, qayerdan eshitgan)",
    description:
      "Hamma maydon ixtiyoriy; bo'sh tana — o'tkazib yuborish. Javobdan keyin " +
      "`surveyCompletedAt` to'ladi va ilova so'rovnomani qayta ko'rsatmaydi. Qayta " +
      'yuborish mumkin (tahrirlash). `heardFrom` — `app-config.survey.heardFromOptions` ' +
      'kodi, `regionCode` — `app-config.regions` kodi; noma‘lum kod `400`.',
  })
  @ApiOkData(UserDto, { description: 'Yangilangan profil' })
  @Post('me/survey')
  @ResponseMessage('common.updated')
  async submitSurvey(@CurrentUser('id') userId: string, @Body() dto: SubmitSurveyDto) {
    return this.meView(await this.survey.submit(userId, dto));
  }

  /**
   * `UserDto` javobini yig'adi — `GET /users/me` va
   * `PATCH /users/me` uchun **yagona** joy.
   *
   * Ilgari `me()` `linkedAccounts` va `isReviewer` ni o'zida
   * qurar, `updateMe()` esa qurmasdi: ikkita javob quruvchi
   * ajralib ketgan va `PATCH` to'liqsiz obyekt qaytarardi
   * (mobil feedback #5).
   */
  private async meView(user: User) {
    const linkedAccounts: Array<{ provider: string; identifier: string }> = [];
    if (user.phone) linkedAccounts.push({ provider: 'PHONE', identifier: user.phone });
    if (user.googleId)
      linkedAccounts.push({ provider: 'GOOGLE', identifier: user.email || "Bog'langan" });
    if (user.appleId)
      linkedAccounts.push({ provider: 'APPLE', identifier: user.email || "Bog'langan" });
    if (user.telegramId) linkedAccounts.push({ provider: 'TELEGRAM', identifier: "Bog'langan" });

    const testPhones = this.config.get<string[]>('auth.testPhones') ?? [];
    const isReviewer = user.phone ? testPhones.includes(user.phone) : false;

    return this.usersService.withRegion({ ...user, isReviewer, linkedAccounts });
  }

  @ApiOperation({
    summary: 'Profil rasmini yuklash',
    description: 'JPEG/PNG/WebP, maksimal 5 MB. Eski rasm avtomatik almashtiriladi.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOkData(UserDto, { description: 'Rasm yuklangan profil' })
  @Post('me/avatar')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  @ResponseMessage('common.updated')
  async uploadAvatar(@CurrentUser('id') userId: string, @UploadedFile() file: Express.Multer.File) {
    // `meView` **har** profil javobida: ilova bitta `UserDto` ni
    // kutadi, maydon ba'zi endpointda bo'lib, ba'zisida yo'qolib
    // qolmasin.
    return this.meView(await this.usersService.setAvatar(userId, file));
  }

  @ApiOperation({ summary: 'Profil rasmini olib tashlash' })
  @ApiOkData(UserDto, { description: 'Rasm olib tashlangan profil' })
  @Delete('me/avatar')
  @ResponseMessage('common.deleted')
  async removeAvatar(@CurrentUser('id') userId: string) {
    return this.meView(await this.usersService.removeAvatar(userId));
  }
}
