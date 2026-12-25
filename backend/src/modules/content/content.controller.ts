import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData } from '@common/swagger';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { ContentService } from './content.service';
import { AssetKind } from './asset-kind.enum';
import { RequestUploadDto } from './dto/request-upload.dto';
import { PreviewAccessDto } from './dto/preview-access.dto';
import { AssetDto, PreviewDeliveryDto, UploadUrlDto } from './dto/asset.dto';
import { TocDto, UpdateTocDto } from './dto/toc.dto';
import { BookChaptersDto, ChaptersQueryDto } from './dto/chapters.dto';

@ApiTags('content')
@Controller()
export class ContentController {
  constructor(private readonly content: ContentService) {}

  @ApiOperation({
    summary: 'Kitob boblari (ochiq)',
    description:
      "Kirish huquqi tekshirilmaydi — kitob sahifasidagi boblar ro'yxati obunasiz " +
      "ham ko'rinadi; kontentning o'zi baribir litsenziya orqali beriladi.\n\n" +
      '`format=AUDIO` — faqat tayyor (`READY`) boblar; `order` ' +
      '`POST /books/:id/content` javobidagi qiymat bilan aynan bir xil ' +
      '(`ChapterItemDto`).\n\n' +
      '`format=EBOOK` — mundarija bandlari va ularga mos bosma bet raqami ' +
      '(`EbookChapterItemDto`: `order`, `title`, `anchor`, `percent`, `printPage`). ' +
      "Mundarijaning o'zi `GET /books/:id` da ham bor, `printPage` esa faqat shu " +
      'yerda — u admin moslik jadvalidan keladi.\n\n' +
      '"Tez orada" formatda ro\'yxat bo\'sh qaytadi.',
  })
  @ApiOkData(BookChaptersDto)
  @Public()
  @Get('books/:id/chapters')
  chapters(@Param('id', ParseUUIDPipe) id: string, @Query() query: ChaptersQueryDto) {
    return this.content.listPublicChapters(id, query.format);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Kontent/preview yuklash uchun presigned URL (admin)',
    description: "Fayl shu URL'ga to'g'ridan-to'g'ri R2'ga PUT qilinadi (server orqali o'tmaydi).",
  })
  @ApiOkData(UploadUrlDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post('editions/:editionId/upload-url')
  requestUpload(
    @Param('editionId', ParseUUIDPipe) editionId: string,
    @Body() dto: RequestUploadDto,
  ) {
    return this.content.requestUpload(editionId, dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Yuklashni tasdiqlash va shifrlashni boshlash (admin)',
    description: "Xom fayl R2'da borligini tekshiradi va navbatga qo'yadi.",
  })
  @ApiQuery({ name: 'kind', enum: AssetKind })
  @ApiQuery({
    name: 'order',
    required: false,
    type: Number,
    description: "Bob tartibi (audio bo'lib yuklash); default 0",
  })
  @ApiOkData(AssetDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post('editions/:editionId/process')
  @ResponseMessage('content.processing_started')
  process(
    @Param('editionId', ParseUUIDPipe) editionId: string,
    @Query('kind', new ParseEnumPipe(AssetKind)) kind: AssetKind,
    @Query('order', new ParseIntPipe({ optional: true })) order = 0,
  ) {
    return this.content.process(editionId, kind, order);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: "Bobni (asset) o'chirish (admin)",
    description:
      "Yozuv va R2'dagi fayllari o'chiriladi; audio bo'lsa edition davomiyligi " +
      'qayta hisoblanadi. Qolgan boblar qayta raqamlanmaydi (1,2,3,4 dan 3-si ' +
      "o'chsa 1,2,4 qoladi) — offline klientlarda boblar aralashib ketmasligi uchun.",
  })
  @ApiQuery({ name: 'kind', enum: AssetKind })
  @ApiQuery({
    name: 'order',
    required: false,
    type: Number,
    description: 'Bob tartibi; default 0',
  })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Delete('editions/:editionId/assets')
  @ResponseMessage('common.deleted')
  async removeAsset(
    @Param('editionId', ParseUUIDPipe) editionId: string,
    @Query('kind', new ParseEnumPipe(AssetKind)) kind: AssetKind,
    @Query('order', new ParseIntPipe({ optional: true })) order = 0,
  ) {
    await this.content.removeAsset(editionId, kind, order);
    return null;
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Edition asset holatlari (admin)' })
  @ApiOkData(AssetDto, { isArray: true })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get('editions/:editionId/assets')
  listStatus(@Param('editionId', ParseUUIDPipe) editionId: string) {
    return this.content.listStatus(editionId);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'E-kitob mundarijasi (admin) — draft yoki tahrirlangan',
    description: "Backend EPUB'dan avtomat ajratadi; bo'sh bo'lsa qo'lda kiritiladi.",
  })
  @ApiOkData(TocDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get('editions/:editionId/toc')
  getToc(@Param('editionId', ParseUUIDPipe) editionId: string) {
    return this.content.getToc(editionId);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Mundarijani saqlash (admin to'liq almashtiradi)" })
  @ApiOkData(TocDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Put('editions/:editionId/toc')
  @ResponseMessage('common.updated')
  updateToc(@Param('editionId', ParseUUIDPipe) editionId: string, @Body() dto: UpdateTocDto) {
    return this.content.updateToc(editionId, dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: "Preview'ni bepul/pullik qilish (admin)",
    description: "Pullik qilinsa kalit faqat litsenziya bilan beriladi (qayta shifrlash yo'q).",
  })
  @ApiOkData(AssetDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Patch('editions/:editionId/preview-access')
  @ResponseMessage('common.updated')
  setPreviewAccess(
    @Param('editionId', ParseUUIDPipe) editionId: string,
    @Body() dto: PreviewAccessDto,
  ) {
    return this.content.setPreviewAccess(editionId, dto.locked);
  }

  @ApiOperation({
    summary: 'Bepul preview (ommaviy)',
    description: "Shifrlangan namunaga signed URL + ochish kaliti. Pullik qilingan bo'lsa 403.",
  })
  @ApiQuery({ name: 'format', enum: BookFormat })
  @ApiOkData(PreviewDeliveryDto)
  @Public()
  @Get('books/:bookId/preview')
  getPreview(
    @Param('bookId', ParseUUIDPipe) bookId: string,
    @Query('format', new ParseEnumPipe(BookFormat)) format: BookFormat,
  ) {
    return this.content.getPreview(bookId, format);
  }
}
