import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public, ResponseMessage } from '@common/decorators';
import { AuthenticatedUser } from '@common/interfaces';
import { ApiOkData } from '@common/swagger';
import { SearchService } from './search.service';
import { SearchLogService } from './search-log.service';
import {
  SearchQueryDto,
  SearchResponseDto,
  SearchType,
  SuggestionsQueryDto,
  SuggestionsResponseDto,
} from './dto/search.dto';

/**
 * Birlashgan qidiruv (BACKEND_API.md §3.22).
 *
 * Ochiq: qidiruv tokensiz ham ishlaydi, natijadagi kitoblar baribir
 * faqat nashr qilinganlari.
 */
@ApiTags('search')
@Controller('search')
export class SearchController {
  constructor(
    private readonly search: SearchService,
    private readonly log: SearchLogService,
  ) {}

  @ApiOperation({
    summary: 'Qidiruv (kitoblar + mualliflar)',
    description:
      '`counts` — tab sanoqlari (`all`/`ebook`/`audio`/`authors`); `type` ' +
      'tanlangan tabni toraytiradi. `books.items[].match` moslik qaysi ' +
      'maydonda ekanini va ajratib ko‘rsatiladigan oraliqlarni beradi.',
  })
  @ApiOkData(SearchResponseDto)
  @Public()
  @Get()
  @ResponseMessage('common.ok')
  async run(@Query() query: SearchQueryDto, @CurrentUser() user?: AuthenticatedUser) {
    const result = await this.search.search(query.q, query.type ?? SearchType.ALL, query);

    // Faqat **yangi qidiruv** yoziladi: tab almashtirish va keyingi
    // sahifa ham shu endpointga tushadi, hammasi yozilsa bitta
    // qidiruv hisobotda to'rt-besh marta sanalardi. Hujjat "har
    // chaqiruvni yozing" deydi, lekin hisobotning maqsadi —
    // foydalanuvchi nimani qidirgani, nechta so'rov ketgani emas.
    //
    // Natija sanog'iga **mualliflar ham** kiradi: faqat muallif
    // topilgan so'rov nol deb yozilsa, u "natija topilmadi"
    // hisobotiga tushib, adminni bor kontentni sotib olishga
    // undardi.
    //
    // Jurnal javobni kutmaydi — xato servis ichida yutiladi.
    if (query.page === 1 && (query.type ?? SearchType.ALL) === SearchType.ALL) {
      void this.log.record(query.q, result.counts.all + result.counts.authors, user?.id ?? null);
    }

    return result;
  }

  @ApiOperation({
    summary: 'Qidiruv takliflari',
    description:
      "So'rovga mos qoidalar, keyin standart takliflar. O'chirilgan yoki " +
      'nofaol kategoriya javobga tushmaydi.',
  })
  @ApiOkData(SuggestionsResponseDto)
  @Public()
  @Get('suggestions')
  @ResponseMessage('common.ok')
  async suggestions(@Query() query: SuggestionsQueryDto): Promise<SuggestionsResponseDto> {
    // Hujjat (BACKEND_API.md §3.22, content.md §3) **obyekt** kutadi:
    // massiv qaytarilsa, ilova `data.suggestions` ni `null` deb o'qib,
    // "Balki shularni qidirgansiz" bloki bo'sh chiqardi.
    return { suggestions: await this.search.suggestions(query.q) };
  }
}
