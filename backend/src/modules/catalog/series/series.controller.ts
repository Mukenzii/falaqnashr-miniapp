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
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { PaginationDto } from '@common/dto';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { AuditAction, AuditEntityType } from '@modules/audit/audit.enum';
import { AuditService, requestContext } from '@modules/audit/audit.service';
import { SeriesService } from './series.service';
import { CreateSeriesDto, SeriesDto, UpdateSeriesDto } from './dto/series.dto';

@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/series')
export class SeriesController {
  constructor(
    private readonly seriesService: SeriesService,
    private readonly auditService: AuditService,
  ) {}

  @ApiOperation({ summary: "Turkumlar ro'yxati (kitoblar soni bilan)" })
  @ApiOkPaginated(SeriesDto)
  @Get()
  @ResponseMessage('common.ok')
  list(@Query() pagination: PaginationDto) {
    return this.seriesService.paginateWithCounts(pagination);
  }

  @ApiOperation({ summary: 'Bitta turkum' })
  @ApiOkData(SeriesDto)
  @Get(':id')
  @ResponseMessage('common.ok')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.seriesService.findByIdWithCount(id);
  }

  @ApiOperation({ summary: 'Turkum yaratish' })
  @ApiOkData(SeriesDto)
  @Post()
  @ResponseMessage('common.created')
  async create(
    @Body() dto: CreateSeriesDto,
    @CurrentUser('id') actorId: string,
    @Req() req: Request,
  ) {
    const series = await this.seriesService.create(dto);
    await this.auditService.record({
      actorId,
      action: AuditAction.CREATE,
      entityType: AuditEntityType.SERIES,
      entityId: series.id,
      entityLabel: series.name?.uz ?? null,
      after: dto,
      ...requestContext(req),
    });
    return { ...series, bookCount: 0 };
  }

  @ApiOperation({ summary: 'Turkumni yangilash (qisman)' })
  @ApiOkData(SeriesDto)
  @Patch(':id')
  @ResponseMessage('common.updated')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSeriesDto,
    @CurrentUser('id') actorId: string,
    @Req() req: Request,
  ) {
    const before = await this.seriesService.findById(id);
    const after = await this.seriesService.update(id, dto);
    await this.auditService.record({
      actorId,
      action: AuditAction.UPDATE,
      entityType: AuditEntityType.SERIES,
      entityId: id,
      entityLabel: after.name?.uz ?? null,
      before: { name: before.name, description: before.description, isActive: before.isActive },
      after: dto,
      ...requestContext(req),
    });
    return this.seriesService.findByIdWithCount(id);
  }

  @ApiOperation({
    summary: "Turkumni o'chirish",
    description: "Ichida kitob bo'lsa 409 — avval kitoblardan olib tashlang.",
  })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Delete(':id')
  @ResponseMessage('common.deleted')
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') actorId: string,
    @Req() req: Request,
  ) {
    const before = await this.seriesService.findById(id);
    await this.seriesService.removeSeries(id);
    await this.auditService.record({
      actorId,
      action: AuditAction.DELETE,
      entityType: AuditEntityType.SERIES,
      entityId: id,
      entityLabel: before.name?.uz ?? null,
      before: { name: before.name, isActive: before.isActive },
      ...requestContext(req),
    });
    return null;
  }
}
