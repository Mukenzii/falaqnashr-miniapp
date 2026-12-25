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
import { CurrentUser, ResponseMessage } from '@common/decorators';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { HighlightsService } from './highlights.service';
import {
  BookHighlightsQueryDto,
  CreateHighlightDto,
  CreatedHighlightDto,
  HighlightDto,
  MyHighlightsQueryDto,
  UpdateHighlightDto,
} from './dto/highlight.dto';

/**
 * Iqtiboslar (BACKEND_API.md §3.26).
 *
 * Ilgari faqat qurilmada (Hive) edi — shuning uchun yong'oq ham,
 * `Iqtibosshunos` nishoni ham hisoblanmasdi.
 */
@ApiTags('highlights')
@ApiBearerAuth('access-token')
@Controller()
export class HighlightsController {
  constructor(private readonly highlights: HighlightsService) {}

  @ApiOperation({
    summary: 'Iqtibos saqlash',
    description:
      "`clientId` bo'yicha idempotent: bir xil kalit bilan qayta yuborilsa " +
      "yangi yozuv yaratilmaydi va yong'oq ikkilanmaydi (o'chirilgani tiklanadi). " +
      "+2 yong'oq — kuniga birinchi 10 ta uchun; qisqa matn rad etilmaydi, " +
      '`acornsAwarded: 0` bilan saqlanadi',
  })
  @ApiOkData(CreatedHighlightDto)
  @Post('books/:bookId/highlights')
  @ResponseMessage('common.created')
  create(
    @CurrentUser('id') userId: string,
    @Param('bookId', ParseUUIDPipe) bookId: string,
    @Body() dto: CreateHighlightDto,
  ) {
    return this.highlights.create(userId, bookId, dto);
  }

  @ApiOperation({
    summary: "Kitob bo'yicha iqtiboslarim",
    description:
      "Sahifalanmaydi — ilova reader ichida butun ro'yxatni ushlab turadi. " +
      "`?updatedSince=` berilsa o'chirilganlar ham `deletedAt` bilan qaytadi",
  })
  @ApiOkData(HighlightDto, { isArray: true })
  @Get('books/:bookId/highlights')
  listForBook(
    @CurrentUser('id') userId: string,
    @Param('bookId', ParseUUIDPipe) bookId: string,
    @Query() query: BookHighlightsQueryDto,
  ) {
    return this.highlights.listForBook(userId, bookId, query);
  }

  @ApiOperation({ summary: 'Barcha iqtiboslarim ("Iqtiboslar" ekrani)' })
  @ApiOkPaginated(HighlightDto)
  @Get('me/highlights')
  listMine(@CurrentUser('id') userId: string, @Query() query: MyHighlightsQueryDto) {
    return this.highlights.listMine(userId, query);
  }

  @ApiOperation({
    summary: 'Turkum yoki izohni o‘zgartirish',
    description:
      "`:id` o'rnida `clientId` ham qabul qilinadi (oflaynda yaratilib, server " +
      "id'si hali kelmagan iqtibos). Matn va `locator` o'zgartirilmaydi",
  })
  @ApiOkData(HighlightDto)
  @Patch('highlights/:id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateHighlightDto,
  ) {
    return this.highlights.update(userId, id, dto);
  }

  @ApiOperation({
    summary: "Iqtibosni o'chirish",
    description:
      "`:id` o'rnida `clientId` ham bo'ladi. Yong'oq qaytarilmaydi va kunlik " +
      'chegara hisobida qoladi',
  })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Delete('highlights/:id')
  @ResponseMessage('common.deleted')
  async remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    await this.highlights.remove(userId, id);
    return null;
  }
}
