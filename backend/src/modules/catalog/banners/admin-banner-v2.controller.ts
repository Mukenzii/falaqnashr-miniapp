import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData } from '@common/swagger';
import { AuditAction, AuditEntityType } from '@modules/audit/audit.enum';
import { AuditService, requestContext } from '@modules/audit/audit.service';
import { BannerV2MetaService } from './banner-v2-meta.service';
import { BannerV2MetaDto, PutBannerV2MetaDto } from './dto/banner-v2-meta.dto';

/**
 * Bannerning v2 ma'lumotlari — **alohida** endpoint (content.md §0, §5).
 *
 * Yo'l `admin/banners/...`: admin panel backenddan oldin deploy
 * qilinadi va shartnomada (`ADMIN_API.md` §191) aynan shu manzil
 * yozilgan. Kitob meta'si ham xuddi shunday (`admin/books/:bookId`).
 */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/banners/:bannerId')
export class AdminBannerV2Controller {
  constructor(
    private readonly metaService: BannerV2MetaService,
    private readonly auditService: AuditService,
  ) {}

  @ApiOperation({
    summary: 'Bannerning v2 ma’lumotlari',
    description: "Hali saqlanmagan bo'lsa 200 va data: null (404 emas).",
  })
  @ApiOkData(BannerV2MetaDto, { description: 'Saqlangan meta yoki null' })
  @Get('v2-meta')
  @ResponseMessage('common.ok')
  get(@Param('bannerId', ParseUUIDPipe) bannerId: string) {
    return this.metaService.find(bannerId);
  }

  @ApiOperation({
    summary: 'Bannerning v2 ma’lumotlarini saqlash',
    description: 'Butun obyekt almashadi (qisman yangilash yo‘q).',
  })
  @ApiOkData(BannerV2MetaDto)
  @Put('v2-meta')
  @ResponseMessage('common.updated')
  async put(
    @Param('bannerId', ParseUUIDPipe) bannerId: string,
    @Body() dto: PutBannerV2MetaDto,
    @CurrentUser('id') actorId: string,
    @Req() req: Request,
  ) {
    const before = await this.metaService.find(bannerId);
    const after = await this.metaService.put(bannerId, dto);
    await this.auditService.record({
      actorId,
      action: before ? AuditAction.UPDATE : AuditAction.CREATE,
      entityType: AuditEntityType.BANNER_V2_META,
      entityId: bannerId,
      entityLabel: await this.metaService.bannerLabel(bannerId),
      before,
      after,
      ...requestContext(req),
    });
    return after;
  }
}
