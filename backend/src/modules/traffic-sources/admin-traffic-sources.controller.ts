import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import {
  AdminTrafficSourceFilterDto,
  CreateTrafficSourceDto,
  TrafficSourceDto,
  UpdateTrafficSourceDto,
} from './dto/traffic-source.dto';
import { TrafficSourcesService } from './traffic-sources.service';

/** Trafik manbalari — adminka (`commerce-notifications-support.md` §11). */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/traffic-sources')
export class AdminTrafficSourcesController {
  constructor(private readonly sources: TrafficSourcesService) {}

  @ApiOperation({
    summary: 'Kampaniyalar ro‘yxati',
    description:
      'Eng yangisi birinchi. Har qatorda tayyor havola va ko‘rsatkichlar: ' +
      'ro‘yxatdan o‘tganlar, to‘lov qilganlar, tushum.',
  })
  @ApiOkPaginated(TrafficSourceDto)
  @Get()
  list(@Query() filter: AdminTrafficSourceFilterDto) {
    return this.sources.list(filter);
  }

  @ApiOperation({ summary: 'Bitta kampaniya' })
  @ApiOkData(TrafficSourceDto)
  @Get(':id')
  getOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.sources.getOne(id);
  }

  @ApiOperation({
    summary: 'Kampaniya yaratish',
    description:
      'Javobdagi `link` ni ulashish kifoya — yangi deep link yo‘li va ilova ' +
      'build’i kerak emas (`/ochish` allaqachon universal havola).',
  })
  @ApiOkData(TrafficSourceDto)
  @Post()
  @ResponseMessage('common.created')
  create(@Body() dto: CreateTrafficSourceDto, @CurrentUser('id') adminId: string) {
    return this.sources.createSource(dto, adminId);
  }

  @ApiOperation({
    summary: 'Kampaniyani tahrirlash',
    description:
      'Kodni o‘zgartirish faqat hali hech kim kelmagan kampaniyada mumkin: ' +
      'aks holda ulashilgan havola va yozilgan tarix uzilib qolardi.',
  })
  @ApiOkData(TrafficSourceDto)
  @Patch(':id')
  @ResponseMessage('common.updated')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTrafficSourceDto,
    @CurrentUser('id') adminId: string,
  ) {
    return this.sources.updateSource(id, dto, adminId);
  }

  @ApiOperation({
    summary: 'Kampaniyani o‘chirish',
    description:
      'Soft-delete: havola endi promokod taklif qilmaydi, lekin undan kelgan ' +
      'foydalanuvchilarda manba kodi qoladi.',
  })
  @Delete(':id')
  @ResponseMessage('common.deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    await this.sources.removeSource(id, adminId);
  }
}
