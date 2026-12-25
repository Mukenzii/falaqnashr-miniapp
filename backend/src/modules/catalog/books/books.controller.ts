import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Public, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { AuthenticatedUser } from '@common/interfaces';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { MAX_IMAGE_BYTES } from '@storage';
import { BooksService } from './books.service';
import { BookFormat } from './book-format.enum';
import { CreateBookDto } from './dto/create-book.dto';
import { UpdateBookDto } from './dto/update-book.dto';
import { BookFilterDto } from './dto/book-filter.dto';
import { PopularFilterDto } from './dto/popular-filter.dto';
import { AdminBookFilterDto } from './dto/admin-book-filter.dto';
import { BookDto } from './dto/book.dto';
import { ChapterMapService } from './chapter-map.service';
import { SyncMapDto } from './dto/chapter-map.dto';

@ApiTags('books')
@Controller('books')
export class BooksController {
  constructor(
    private readonly booksService: BooksService,
    private readonly chapterMapService: ChapterMapService,
  ) {}

  @ApiOperation({
    summary: "Kitoblar ro'yxati (ommaviy)",
    description:
      'Filtrlar: categoryId, authorId, collectionId, format, accessType, search. Sahifalangan.',
  })
  @ApiOkPaginated(BookDto)
  @Public()
  @Get()
  list(@Query() filter: BookFilterDto) {
    return this.booksService.listPublic(filter);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: "Admin: barcha kitoblar ro'yxati (har holat)",
    description: "DRAFT/PROCESSING/PUBLISHED — `status` bilan filtrlasa bo'ladi.",
  })
  @ApiOkPaginated(BookDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get('admin')
  listAdmin(@Query() filter: AdminBookFilterDto) {
    return this.booksService.listAdmin(filter);
  }

  @ApiOperation({
    summary: 'Bosh sahifa: yangi kitoblar (ommaviy)',
    description:
      "Eng so'nggi chop etilgan kitoblar. `limit` (default 10, maks 50), " +
      '`format` (AUDIO/EBOOK) — berilmasa hammasi.',
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'format', required: false, enum: BookFormat })
  @ApiOkData(BookDto, { isArray: true })
  @Public()
  @Get('new')
  listNew(
    @Query('limit') limit?: string,
    @Query('format', new ParseEnumPipe(BookFormat, { optional: true })) format?: BookFormat,
  ) {
    return this.booksService.listNew(this.parseLimit(limit), format);
  }

  @ApiOperation({
    summary: 'Bosh sahifa: tavsiya etilganlar (ommaviy)',
    description:
      "Yuqori reyting va mashhurlik bo'yicha. `limit` (default 10, maks 50), " +
      '`format` (AUDIO/EBOOK) — berilmasa hammasi.',
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'format', required: false, enum: BookFormat })
  @ApiOkData(BookDto, { isArray: true })
  @Public()
  @Get('recommended')
  listRecommended(
    @Query('limit') limit?: string,
    @Query('format', new ParseEnumPipe(BookFormat, { optional: true })) format?: BookFormat,
    // Versiya **ko'rsatilmaydi**: `BookFilterDto.categoryId` ham
    // `@IsUUID()` (har qanday versiya) va shu kontrollerdagi
    // qolgan pipe'lar ham versiyasiz — bir xil turkum id'si
    // `/books?categoryId=` da qabul qilinib, bu yerda rad
    // etilmasligi kerak.
    @Query('categoryId', new ParseUUIDPipe({ optional: true }))
    categoryId?: string,
  ) {
    return this.booksService.listRecommended(this.parseLimit(limit), format, categoryId);
  }

  @ApiOperation({
    summary: "Eng ko'p tinglangan / o'qilgan (ommaviy)",
    description:
      'Tartib — **haqiqiy tinglash daqiqalari** (`accepted_seconds`), sharh soni emas: ' +
      '`GET /books?sort=popular` dagi mezondan (sharh soni) **farq qiladi**, shuning ' +
      "uchun janr va davomiylik chiplari ham shu endpointdan so'ralsin — tartib " +
      '"Barchasi" chipidagi bilan bir xil bo\'lsin. ' +
      '`period`: 7d | 30d (standart) | 90d | all (`week`/`month`/`quarter` ham qabul ' +
      "qilinadi). `format` berilsa shu formatdagi sessiyalar sanaladi. Sessiya ma'lumoti " +
      "yetarli bo'lmasa qolgan o'rinlar sharh soni bo'yicha to'ldiriladi — bo'lim " +
      "ilovada bo'sh ko'rinmasin.",
  })
  @ApiOkData(BookDto, { isArray: true })
  @Public()
  @Get('popular')
  listPopular(@Query() filter: PopularFilterDto) {
    return this.booksService.listPopular(
      filter.effectiveLimit,
      filter.effectivePeriod,
      filter.format,
      { categoryId: filter.categoryId, maxDurationSeconds: filter.maxDurationSeconds },
    );
  }

  @ApiOperation({
    summary: "Bitta kitob (barcha bog'lanishlar bilan)",
    description:
      'Ochiq: token shart emas. Nashr qilinmagan kitob faqat adminga ' +
      "ko'rinadi (adminka tahrirlash ekranini shu endpointdan to'ldiradi).",
  })
  @ApiOkData(BookDto)
  @Public()
  @Get(':idOrSlug')
  get(@Param('idOrSlug') idOrSlug: string, @CurrentUser() user?: AuthenticatedUser) {
    const isAdmin = user?.role === Role.ADMIN || user?.role === Role.SUPER_ADMIN;
    // Token bo'lsa `isSaved` ham qaytadi (#23); tokensiz — maydon yo'q.
    return this.booksService.findDetailedByIdOrSlug(idOrSlug, isAdmin, user?.id);
  }

  @ApiOperation({
    summary: "O'xshash kitoblar",
    description:
      "Avval admin qo'lda tanlaganlari, keyin birinchi kategoriya bo'yicha " +
      'avtomatik to‘ldiriladi. Faqat nashr qilingan kitoblar.',
  })
  @ApiOkData(BookDto, { isArray: true })
  @Public()
  @Get(':idOrSlug/similar')
  similar(@Param('idOrSlug') idOrSlug: string, @Query('limit') limit?: string) {
    // Slug ham qabul qilinadi: kitob sahifasi ulashilgan havoladan
    // (`/book/<slug>`) ochiladi va ilova o'sha identifikatorni
    // ishlatadi — UUID talab qilinsa, 400 olardi.
    return this.booksService.listSimilar(idOrSlug, this.parseLimit(limit));
  }

  @ApiOperation({
    summary: 'Audio ↔ matn sinxron xaritasi',
    description:
      "Bob darajasida (Qaror Q14). Moslik yo'q bo'lsa `points` bo'sh — " +
      'ilova "Sinxron" blokini yashiradi. `audioChapter` **0 dan**.',
  })
  @ApiOkData(SyncMapDto)
  @Public()
  @Get(':idOrSlug/sync-map')
  syncMap(@Param('idOrSlug') idOrSlug: string) {
    // `/similar` kabi slug ham qabul qilinadi: kitob sahifasi ulashilgan
    // havoladan ochiladi va ilova o'sha identifikatorni ishlatadi.
    return this.chapterMapService.syncMap(idOrSlug);
  }

  /** `limit` so'rov parametrini xavfsiz 1–50 oralig'iga keltiradi (default 10). */
  private parseLimit(raw?: string): number {
    const parsed = raw ? parseInt(raw, 10) : 10;
    return Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), 50) : 10;
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Kitob qo'shish (admin)" })
  @ApiOkData(BookDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post()
  @ResponseMessage('common.created')
  create(@Body() dto: CreateBookDto) {
    return this.booksService.create(dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Kitobni yangilash (admin)' })
  @ApiOkData(BookDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Patch(':id')
  @ResponseMessage('common.updated')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBookDto) {
    return this.booksService.update(id, dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Kitob muqovasini yuklash (admin)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOkData(BookDto, { description: 'Muqova yuklangan kitob' })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post(':id/cover')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  @ResponseMessage('common.updated')
  uploadCover(@Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File) {
    return this.booksService.setCover(id, file);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Kitobni o'chirish (admin, soft-delete)" })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Delete(':id')
  @ResponseMessage('common.deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.booksService.remove(id);
    return null;
  }
}
