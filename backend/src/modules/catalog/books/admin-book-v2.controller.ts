import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData } from '@common/swagger';
import { AuditAction, AuditEntityType } from '@modules/audit/audit.enum';
import { AuditService, requestContext } from '@modules/audit/audit.service';
import { BookV2MetaService } from './book-v2-meta.service';
import { BookV2MetaDto, PutBookV2MetaDto } from './dto/book-v2-meta.dto';
import { ChapterMapService } from './chapter-map.service';
import { ChapterMapDto, PutChapterMapDto } from './dto/chapter-map.dto';

/**
 * Kitobning v2 ma'lumotlari — **alohida** endpoint (content.md §0).
 *
 * Admin panel backenddan oldin deploy qilinadi va v1 `PATCH /books/:id`
 * tanasiga yangi maydon yubormaydi; shu sababli v2 maydonlari v1
 * kontrollerga qo'shilmaydi.
 */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/books/:bookId')
export class AdminBookV2Controller {
  constructor(
    private readonly metaService: BookV2MetaService,
    private readonly chapterMapService: ChapterMapService,
    private readonly auditService: AuditService,
  ) {}

  @ApiOperation({
    summary: 'Kitobning v2 ma’lumotlari',
    description: "Hali saqlanmagan bo'lsa 200 va data: null (404 emas).",
  })
  @ApiOkData(BookV2MetaDto, { description: 'Saqlangan meta yoki null' })
  @Get('v2-meta')
  @ResponseMessage('common.ok')
  get(@Param('bookId', ParseUUIDPipe) bookId: string) {
    return this.metaService.find(bookId);
  }

  @ApiOperation({
    summary: 'Kitobning v2 ma’lumotlarini saqlash',
    description: 'Butun obyekt almashadi (qisman yangilash yo‘q).',
  })
  @ApiOkData(BookV2MetaDto)
  @Put('v2-meta')
  @ResponseMessage('common.updated')
  async put(
    @Param('bookId', ParseUUIDPipe) bookId: string,
    @Body() dto: PutBookV2MetaDto,
    @CurrentUser('id') actorId: string,
    @Req() req: Request,
  ) {
    const before = await this.metaService.find(bookId);
    const after = await this.metaService.put(bookId, dto);
    await this.auditService.record({
      actorId,
      action: before ? AuditAction.UPDATE : AuditAction.CREATE,
      entityType: AuditEntityType.BOOK_V2_META,
      entityId: bookId,
      entityLabel: await this.metaService.bookLabel(bookId),
      before,
      after,
      ...requestContext(req),
    });
    return after;
  }

  @ApiOperation({
    summary: 'Bob ↔ bet ↔ audio moslik jadvali',
    description: "Hali saqlanmagan bo'lsa 200 va data: null (404 emas).",
  })
  @ApiOkData(ChapterMapDto, { description: 'Saqlangan jadval yoki null' })
  @Get('chapter-map')
  @ResponseMessage('common.ok')
  getChapterMap(@Param('bookId', ParseUUIDPipe) bookId: string) {
    return this.chapterMapService.find(bookId);
  }

  @ApiOperation({
    summary: 'Moslik jadvalini saqlash',
    description: 'Butun jadval almashadi; har saqlashda `version` oshadi.',
  })
  @ApiOkData(ChapterMapDto)
  @Put('chapter-map')
  @ResponseMessage('common.updated')
  async putChapterMap(
    @Param('bookId', ParseUUIDPipe) bookId: string,
    @Body() dto: PutChapterMapDto,
    @CurrentUser('id') actorId: string,
    @Req() req: Request,
  ) {
    const before = await this.chapterMapService.find(bookId);
    const after = await this.chapterMapService.put(bookId, dto);
    await this.auditService.record({
      actorId,
      action: before ? AuditAction.UPDATE : AuditAction.CREATE,
      entityType: AuditEntityType.CHAPTER_MAP,
      entityId: bookId,
      entityLabel: await this.metaService.bookLabel(bookId),
      before,
      after,
      ...requestContext(req),
    });
    return after;
  }
}
