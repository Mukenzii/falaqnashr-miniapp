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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public, ResponseMessage, Roles } from '@common/decorators';
import { AuthenticatedUser } from '@common/interfaces';
import { Role } from '@common/enums';
import { PaginationDto } from '@common/dto';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { MAX_IMAGE_BYTES } from '@storage';
import { BannersService } from './banners.service';
import { CreateBannerDto } from './dto/create-banner.dto';
import { UpdateBannerDto } from './dto/update-banner.dto';
import { BannerDto } from './dto/banner.dto';
import {
  ANONYMOUS_VIEWER,
  BannerV2ProjectionService,
  viewerFromFormats,
} from './banner-v2-projection.service';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';

@ApiTags('banners')
@Controller('banners')
export class BannersController {
  constructor(
    private readonly bannersService: BannersService,
    private readonly v2Projection: BannerV2ProjectionService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  @ApiOperation({
    summary: 'Bosh sahifa bannerlari (ommaviy)',
    description: 'Faqat faol va aksiya oynasi ichidagi bannerlar, sortOrder tartibida.',
  })
  @ApiOkData(BannerDto, { isArray: true })
  @Public()
  @Get()
  async list(@CurrentUser() user?: AuthenticatedUser) {
    const banners = await this.bannersService.listPublic();
    // Token ixtiyoriy: mehmon obunasiz hisoblanadi va faqat `ALL`,
    // `NON_SUBSCRIBER`, `NON_GOLD` bannerlarni ko'radi (content.md §5).
    const viewer = user
      ? viewerFromFormats(await this.subscriptions.getActiveFormats(user.id))
      : ANONYMOUS_VIEWER;
    return this.v2Projection.filterByAudience(banners, viewer);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Admin: barcha bannerlar (sahifalangan)' })
  @ApiOkPaginated(BannerDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get('admin')
  listAdmin(@Query() pagination: PaginationDto) {
    return this.bannersService.paginate(pagination, {
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Bitta banner (admin)' })
  @ApiOkData(BannerDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.bannersService.findById(id);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Banner qo'shish (admin)" })
  @ApiOkData(BannerDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post()
  @ResponseMessage('common.created')
  create(@Body() dto: CreateBannerDto) {
    return this.bannersService.create(dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Bannerni yangilash (admin)' })
  @ApiOkData(BannerDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Patch(':id')
  @ResponseMessage('common.updated')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBannerDto) {
    return this.bannersService.update(id, dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Banner rasmini yuklash (admin)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOkData(BannerDto, { description: 'Rasm yuklangan banner' })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post(':id/image')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  @ResponseMessage('common.updated')
  uploadImage(@Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File) {
    return this.bannersService.setImage(id, file);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Bannerni o'chirish (admin, soft-delete)" })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Delete(':id')
  @ResponseMessage('common.deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.bannersService.remove(id);
    return null;
  }
}
