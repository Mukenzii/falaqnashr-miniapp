import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ResponseMessage } from '@common/decorators';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { BookDto } from '@modules/catalog/books/dto/book.dto';
import { LibraryService } from './library.service';
import {
  LibraryCountsDto,
  ContinueQueryDto,
  ContinueDto,
  BookmarkDto,
  CreateBookmarkDto,
  LibraryQueryDto,
  LibraryTab,
  ProgressDto,
  UpsertProgressDto,
} from './dto/library.dto';

@ApiTags('library')
@ApiBearerAuth('access-token')
@Controller()
export class LibraryController {
  constructor(private readonly library: LibraryService) {}

  @ApiOperation({
    summary: 'Kutubxona (tablar va tartib)',
    description:
      '`tab`: ALL | SAVED | PURCHASED | DOWNLOADED | NOW_READING | AUDIO | FINISHED. ' +
      '`sort`: recent (standart) | title | progress. Har element ichida `myProgress`.',
  })
  @ApiOkPaginated(BookDto)
  @Get('library')
  list(@CurrentUser('id') userId: string, @Query() query: LibraryQueryDto) {
    return this.library.list(userId, query.tab ?? LibraryTab.ALL, query, query.sort);
  }

  @ApiOperation({
    summary: 'Tablar ustidagi sonlar',
    description: "`DOWNLOADED` yo'q — yuklab olinganlar faqat qurilmada, ilova o'zi sanaydi.",
  })
  @ApiOkData(LibraryCountsDto)
  @Get('library/counts')
  counts(@CurrentUser('id') userId: string) {
    return this.library.counts(userId);
  }

  @ApiOperation({
    summary: "Davom ettirish vidjeti (eng so'nggi progress + kitob)",
    description:
      '`?format=EBOOK|AUDIO` berilsa — shu formatda progressi eng yangi bitta ' +
      'kitob. Berilmasa oxirgi ochilgani. Javobdagi `book` va `progress` ' +
      "maydonlari o'zgarmagan; qolganlari qo'shimcha.",
  })
  @ApiOkData(ContinueDto, { description: 'ContinueDto yoki null' })
  @Get('library/continue')
  continueReading(@CurrentUser('id') userId: string, @Query() query: ContinueQueryDto) {
    return this.library.continueReading(userId, query.format);
  }

  @ApiOperation({ summary: 'Kitobni saqlash (wishlist, idempotent)' })
  @ApiOkData(undefined, { description: 'Saqlandi (data: null)' })
  @Post('books/:bookId/save')
  @ResponseMessage('common.ok')
  async save(@CurrentUser('id') userId: string, @Param('bookId', ParseUUIDPipe) bookId: string) {
    await this.library.save(userId, bookId);
    return null;
  }

  @ApiOperation({ summary: 'Saqlangandan olib tashlash (idempotent)' })
  @ApiOkData(undefined, { description: 'Olib tashlandi (data: null)' })
  @Delete('books/:bookId/save')
  @ResponseMessage('common.ok')
  async unsave(@CurrentUser('id') userId: string, @Param('bookId', ParseUUIDPipe) bookId: string) {
    await this.library.unsave(userId, bookId);
    return null;
  }

  @ApiOperation({
    summary: 'Progressni yangilash (resume position, ilova davriy yuboradi)',
  })
  @ApiOkData(ProgressDto)
  @Put('books/:bookId/progress')
  @ResponseMessage('common.ok')
  upsertProgress(
    @CurrentUser('id') userId: string,
    @Param('bookId', ParseUUIDPipe) bookId: string,
    @Body() dto: UpsertProgressDto,
  ) {
    return this.library.upsertProgress(userId, bookId, dto);
  }

  @ApiOperation({ summary: "Kitob bo'yicha progresslarim (audio + e-kitob)" })
  @ApiOkData(ProgressDto, { isArray: true })
  @Get('books/:bookId/progress')
  getProgress(@CurrentUser('id') userId: string, @Param('bookId', ParseUUIDPipe) bookId: string) {
    return this.library.getProgress(userId, bookId);
  }

  @ApiOperation({ summary: "Xatcho'p qo'shish" })
  @ApiOkData(BookmarkDto)
  @Post('books/:bookId/bookmarks')
  @ResponseMessage('common.created')
  addBookmark(
    @CurrentUser('id') userId: string,
    @Param('bookId', ParseUUIDPipe) bookId: string,
    @Body() dto: CreateBookmarkDto,
  ) {
    return this.library.addBookmark(userId, bookId, dto);
  }

  @ApiOperation({ summary: "Kitob bo'yicha xatcho'plarim" })
  @ApiOkData(BookmarkDto, { isArray: true })
  @Get('books/:bookId/bookmarks')
  listBookmarks(@CurrentUser('id') userId: string, @Param('bookId', ParseUUIDPipe) bookId: string) {
    return this.library.listBookmarks(userId, bookId);
  }

  @ApiOperation({ summary: "Xatcho'pni o'chirish" })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Delete('bookmarks/:id')
  @ResponseMessage('common.deleted')
  async removeBookmark(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    await this.library.removeBookmark(userId, id);
    return null;
  }
}
