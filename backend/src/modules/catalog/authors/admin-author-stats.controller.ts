import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData } from '@common/swagger';
import { AuthorsService } from './authors.service';
import { AuthorStatsService } from './author-stats.service';
import { AuthorStatsDto } from './dto/author-stats.dto';

/**
 * Muallif statistikasi — admin tahririda ko'rsatiladi (content.md §9).
 *
 * Ommaviy `GET /authors/:id` ham shu raqamlarni qaytaradi; bu yerda
 * alohida endpoint shartnomada so'ralgani uchun bor va adminka uni
 * muallifning qolgan ma'lumotlaridan mustaqil yuklaydi.
 */
@ApiTags('admin')
@ApiBearerAuth('access-token')
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
@Controller('admin/authors/:authorId')
export class AdminAuthorStatsController {
  constructor(
    private readonly authors: AuthorsService,
    private readonly stats: AuthorStatsService,
  ) {}

  @ApiOperation({ summary: 'Muallif statistikasi' })
  @ApiOkData(AuthorStatsDto)
  @Get('stats')
  @ResponseMessage('common.ok')
  async get(@Param('authorId', ParseUUIDPipe) authorId: string) {
    // Mavjudligini tekshiramiz: yo'q muallif uchun nollar qaytarish
    // adminni "statistika yig'ilmagan" deb chalg'itardi.
    await this.authors.findById(authorId);
    return this.stats.forAuthor(authorId);
  }
}
