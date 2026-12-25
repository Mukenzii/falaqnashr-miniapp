import { ResolveDeviceLimitDto } from './dto/device-limit.dto';
import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Post,
  Param,
  BadRequestException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser, Public, ResponseMessage } from '@common/decorators';
import { ApiErrorResponseDto, ApiOkData } from '@common/swagger';
import { AuthenticatedUser } from '@common/interfaces';
import { LinkableProvider } from '@modules/users/users.service';
import { AuthService } from './auth.service';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RequestOtpDto } from './dto/request-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { AppleLoginDto } from './dto/apple-login.dto';
import { TelegramLinkDto, TelegramLoginDto } from './dto/telegram-login.dto';
import { AdminLoginDto } from './dto/admin-login.dto';
import { AuthResultDto, OtpRequestResultDto, TokenPairDto } from './dto/auth-response.dto';

/**
 * Sezgir OTP endpointlari uchun qattiqroq limit (IP bo'yicha, 60s oyna):
 * SMS-bombing va kodni qo'pol kuch bilan topishga qarshi. Telefon bo'yicha
 * resend cooldown OtpService'da alohida ta'minlanadi.
 */
const OTP_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

/** Admin login — parol brute-force'ga qarshi qattiqroq limit. */
const ADMIN_LOGIN_THROTTLE = { default: { limit: 5, ttl: 60_000 } };

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @ApiOperation({
    summary: 'Telefon raqamga OTP yuborish (signup yoki login)',
    description:
      "`fullName` bilan — ro'yxatdan o'tish (signup). `fullName`siz — login: " +
      "akkaunt mavjud bo'lishi shart, aks holda 404 (SMS yuborilmaydi). " +
      'Demo rejimda kod javobning `data.code` maydonida ham qaytadi.',
  })
  @ApiOkData(OtpRequestResultDto, { description: 'Kod yuborildi' })
  @ApiBadRequestResponse({
    description: "Validatsiya xatosi yoki qayta yuborish oralig'i o'tmagan",
    type: ApiErrorResponseDto,
  })
  @Public()
  @Throttle(OTP_THROTTLE)
  @Post('otp/request')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('auth.otp_sent')
  requestOtp(@Body() dto: RequestOtpDto) {
    return this.authService.requestOtp(dto.phone, dto.fullName, dto.source);
  }

  @ApiOperation({
    summary: "OTP'ni tasdiqlash va token olish",
    description: 'Foydalanuvchi topiladi yoki yaratiladi va access/refresh token beriladi.',
  })
  @ApiOkData(AuthResultDto, { description: 'Muvaffaqiyatli kirish' })
  @ApiUnauthorizedResponse({
    description: "Kod noto'g'ri yoki urinishlar tugagan",
    type: ApiErrorResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Kod muddati tugagan yoki validatsiya xatosi',
    type: ApiErrorResponseDto,
  })
  @Public()
  @Throttle(OTP_THROTTLE)
  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('auth.login_success')
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto.phone, dto.code, dto.deviceId, dto.onDeviceLimit);
  }

  @ApiOperation({
    summary: "Qurilmalar soni to'lganda: qaysi qurilma chiqarilsin (B9)",
    description:
      "Login `onDeviceLimit: 'ASK'` bilan `409 DEVICE_LIMIT` qaytarganda chaqiriladi. " +
      '`details.ticket` 5 daqiqa amal qiladi va bir martalik. Muvaffaqiyatda login javobi bilan bir xil. ' +
      'Yetarli qurilma tanlanmasa — yangi chipta bilan yana 409.',
  })
  @ApiOkData(AuthResultDto, { description: 'Muvaffaqiyatli kirish' })
  @ApiUnauthorizedResponse({
    description: "Chipta noto'g'ri yoki muddati o'tgan",
    type: ApiErrorResponseDto,
  })
  @Public()
  @Throttle(OTP_THROTTLE)
  @Post('device-limit/resolve')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('auth.login_success')
  resolveDeviceLimit(@Body() dto: ResolveDeviceLimitDto) {
    return this.authService.resolveDeviceLimit(dto.ticket, dto.signOutSessionIds);
  }

  @ApiOperation({
    summary: 'Admin panel kirishi (email + parol)',
    description: 'Faqat ADMIN/SUPER_ADMIN akkauntlar. Brute-force himoyasi: 5 urinish/daqiqa.',
  })
  @ApiOkData(AuthResultDto, { description: 'Muvaffaqiyatli kirish' })
  @ApiUnauthorizedResponse({
    description: "Login yoki parol noto'g'ri",
    type: ApiErrorResponseDto,
  })
  @Public()
  @Throttle(ADMIN_LOGIN_THROTTLE)
  @Post('admin/login')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('auth.login_success')
  loginAdmin(@Body() dto: AdminLoginDto) {
    return this.authService.loginAdmin(dto.email, dto.password, dto.deviceId);
  }

  @ApiOperation({ summary: "Google orqali kirish/ro'yxatdan o'tish" })
  @ApiOkData(AuthResultDto, { description: 'Muvaffaqiyatli kirish' })
  @ApiUnauthorizedResponse({
    description: 'Google token tekshirilmadi',
    type: ApiErrorResponseDto,
  })
  @Public()
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('auth.login_success')
  google(@Body() dto: GoogleLoginDto) {
    return this.authService.loginWithGoogle(
      dto.idToken,
      dto.deviceId,
      dto.source,
      dto.onDeviceLimit,
    );
  }

  @ApiOperation({ summary: "Apple orqali kirish/ro'yxatdan o'tish" })
  @ApiOkData(AuthResultDto, { description: 'Muvaffaqiyatli kirish' })
  @ApiUnauthorizedResponse({
    description: 'Apple token tekshirilmadi',
    type: ApiErrorResponseDto,
  })
  @Public()
  @Post('apple')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('auth.login_success')
  apple(@Body() dto: AppleLoginDto) {
    return this.authService.loginWithApple(
      dto.identityToken,
      dto.fullName,
      dto.deviceId,
      dto.source,
      dto.onDeviceLimit,
    );
  }

  @ApiOperation({
    summary: 'Sign in / sign up through the Telegram Mini App',
    description:
      'The Mini App sends `Telegram.WebApp.initData` unmodified; the server verifies the ' +
      'signature with the bot token and checks that `auth_date` is recent. With ' +
      '`createIfMissing: false` an unlinked account gets `404 TELEGRAM_NOT_LINKED`.',
  })
  @ApiOkData(AuthResultDto, { description: 'Signed in' })
  @ApiUnauthorizedResponse({
    description: 'The initData signature is invalid or expired',
    type: ApiErrorResponseDto,
  })
  @Public()
  @Throttle(OTP_THROTTLE)
  @Post('telegram')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('auth.login_success')
  telegram(@Body() dto: TelegramLoginDto) {
    return this.authService.loginWithTelegram(
      dto.initData,
      dto.deviceId,
      dto.source,
      dto.onDeviceLimit,
      dto.createIfMissing ?? true,
    );
  }

  @ApiOperation({ summary: 'Access token yangilash (refresh rotation)' })
  @ApiOkData(TokenPairDto, { description: 'Yangi token juftligi' })
  @ApiUnauthorizedResponse({
    description: 'Refresh token yaroqsiz yoki muddati tugagan',
    type: ApiErrorResponseDto,
  })
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('auth.token_refreshed')
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Tizimdan chiqish (refresh tokenlarni bekor qilish)' })
  @ApiOkData(undefined, { description: 'Chiqildi (data: null)' })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('auth.logout_success')
  async logout(@CurrentUser() user: AuthenticatedUser) {
    await this.authService.logout(user.id, user.deviceId);
    return null;
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: "Akkauntni o'chirish",
    description:
      "Akkaunt soft-delete qilinadi va barcha sessiyalar bekor bo'ladi. " +
      "O'sha telefon/email keyin qayta ro'yxatdan o'tishda ishlatsa bo'ladi.",
  })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @Delete('account')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('auth.account_deleted')
  async deleteAccount(@CurrentUser() user: AuthenticatedUser) {
    await this.authService.deleteAccount(user.id);
    return null;
  }

  // --- ACCOUNT LINKING (ULASH) ENDPOINTLARI --- //

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Joriy akkauntga Google hisobini ulash' })
  @ApiOkData(undefined, { description: 'Muvaffaqiyatli ulandi' })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @Post('link/google')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('common.ok')
  async linkGoogle(@CurrentUser() user: AuthenticatedUser, @Body() dto: GoogleLoginDto) {
    await this.authService.linkWithGoogle(user.id, dto.idToken);
    return null;
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Joriy akkauntga Apple hisobini ulash' })
  @ApiOkData(undefined, { description: 'Muvaffaqiyatli ulandi' })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @Post('link/apple')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('common.ok')
  async linkApple(@CurrentUser() user: AuthenticatedUser, @Body() dto: AppleLoginDto) {
    await this.authService.linkWithApple(user.id, dto.identityToken, dto.fullName);
    return null;
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Link a Telegram account to the current account (Mini App initData)' })
  @ApiOkData(undefined, { description: 'Linked' })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @Post('link/telegram')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('common.ok')
  async linkTelegram(@CurrentUser() user: AuthenticatedUser, @Body() dto: TelegramLinkDto) {
    await this.authService.linkWithTelegram(user.id, dto.initData);
    return null;
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Joriy akkauntga telefon raqam ulash uchun OTP so'rash" })
  @ApiOkData(OtpRequestResultDto, { description: 'Kod yuborildi' })
  @ApiBadRequestResponse({ type: ApiErrorResponseDto })
  @Throttle(OTP_THROTTLE)
  @Post('link/phone/request')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('auth.otp_sent')
  requestPhoneLinkOtp(@CurrentUser() user: AuthenticatedUser, @Body() dto: RequestOtpDto) {
    return this.authService.requestPhoneLinkOtp(user.id, dto.phone);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Joriy akkauntga telefon raqamni OTP orqali tasdiqlab ulash' })
  @ApiOkData(undefined, { description: 'Muvaffaqiyatli ulandi' })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @Throttle(OTP_THROTTLE)
  @Post('link/phone/verify')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('common.ok')
  async verifyPhoneLinkOtp(@CurrentUser() user: AuthenticatedUser, @Body() dto: VerifyOtpDto) {
    await this.authService.verifyPhoneLinkOtp(user.id, dto.phone, dto.code);
    return null;
  }
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Joriy akkauntdan ulanishni (provider) uzib tashlash' })
  @ApiOkData(undefined, { description: 'Muvaffaqiyatli uzildi' })
  @ApiBadRequestResponse({ description: 'Kamida bitta ulanish usuli qolishi shart' })
  @Delete('link/:provider')
  @ResponseMessage('common.deleted')
  async unlinkProvider(
    @CurrentUser() user: AuthenticatedUser,
    @Param('provider') provider: string,
  ) {
    const p = provider.toUpperCase();
    if (!['GOOGLE', 'APPLE', 'TELEGRAM', 'PHONE'].includes(p)) {
      throw new BadRequestException('Invalid provider');
    }
    await this.authService.unlinkAccount(user.id, p as LinkableProvider);
    return null;
  }
}
