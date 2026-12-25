import { AuthenticatedUser } from '@common/interfaces';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { CurrentUser, ResponseMessage } from '@common/decorators';
import { ApiErrorResponseDto, ApiOkData } from '@common/swagger';
import { DevicesService } from './devices.service';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { DeviceDto } from './dto/device.dto';

@ApiTags('devices')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse({
  description: "Avtorizatsiyadan o'tilmagan",
  type: ApiErrorResponseDto,
})
@Controller('devices')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @ApiOperation({
    summary: "Qurilmani ro'yxatga olish / yangilash",
    description:
      "Login'dan keyin chaqiriladi. publicKey kelajakda envelope-shifrlashda, " +
      "fcmToken push uchun ishlatiladi. userId+deviceId bo'yicha upsert.",
  })
  @ApiOkData(DeviceDto)
  @Post()
  @ResponseMessage('common.ok')
  register(@CurrentUser('id') userId: string, @Body() dto: RegisterDeviceDto) {
    return this.devicesService.register(userId, dto);
  }

  @ApiOperation({
    summary: 'Mening qurilmalarim',
    description:
      '`signedIn` — faol sessiyasi bor (qurilma limitiga sanaladi), `current` — shu qurilma. ' +
      'Qurilmani chiqarish: `DELETE /devices/:id`.',
  })
  @ApiOkData(DeviceDto, { isArray: true })
  @Get()
  @ResponseMessage('common.ok')
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.devicesService.list(user.id, user.deviceId);
  }

  @ApiOperation({ summary: "Qurilmani o'chirish" })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Delete(':id')
  @ResponseMessage('common.deleted')
  async remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    await this.devicesService.remove(userId, id);
    return null;
  }
}
