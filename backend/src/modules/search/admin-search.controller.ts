import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData } from '@common/swagger';
import { SearchLogService } from './search-log.service';
import { SearchReportDto, SearchReportQueryDto } from './dto/search-report.dto';

/**
 * Qidiruv hisoboti — adminka "Qidiruv sozlamalari" sahifasi pastida
 * (content.md §10).
 */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/search')
export class AdminSearchController {
  constructor(private readonly log: SearchLogService) {}

  @ApiOperation({
    summary: 'Mashhur va natijasiz qidiruvlar',
    description:
      '`POPULAR` — eng ko‘p qidirilganlar; `NO_RESULTS` — hech qachon natija ' +
      'bermaganlar (katalogda nima yetishmayotganini ko‘rsatadi). Javobda faqat ' +
      'agregat: kim qidirgani saqlansa ham hech qachon chiqmaydi.',
  })
  @ApiOkData(SearchReportDto)
  @Get('queries')
  @ResponseMessage('common.ok')
  async queries(@Query() filter: SearchReportQueryDto): Promise<SearchReportDto> {
    return { items: await this.log.report(filter) };
  }
}
