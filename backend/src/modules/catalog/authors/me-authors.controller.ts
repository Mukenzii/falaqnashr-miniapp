import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ResponseMessage } from '@common/decorators';
import { PaginationDto } from '@common/dto';
import { ApiOkPaginated } from '@common/swagger';
import { AuthorsService } from './authors.service';
import { AuthorStatsService } from './author-stats.service';
import { AuthorDto } from './dto/author.dto';
import { Author } from './author.entity';

/**
 * Foydalanuvchining o'z ma'lumotlari — muallif qismi.
 *
 * Yo'l shartnomada aniq yozilgan: `GET /me/followed-authors`
 * (BACKEND_API.md §3.23). Shuning uchun u `authors` kontrollerida
 * emas, `me` fazosida turadi — mobil jamoa o'sha manzilga yozadi.
 */
@ApiTags('authors')
@ApiBearerAuth('access-token')
@Controller('me')
export class MeAuthorsController {
  constructor(
    private readonly authors: AuthorsService,
    private readonly stats: AuthorStatsService,
  ) {}

  @ApiOperation({ summary: 'Men kuzatayotgan mualliflar' })
  @ApiOkPaginated(AuthorDto)
  @Get('followed-authors')
  @ResponseMessage('common.ok')
  async followedAuthors(@CurrentUser('id') userId: string, @Query() pagination: PaginationDto) {
    const page = await this.authors.followedAuthors(userId, pagination);
    await attachFollowedStats(this.stats, page.items, userId);
    return page;
  }
}

/**
 * Statistikani biriktiradi. Bu ro'yxatdagi har bir muallif ta'rifiga
 * ko'ra kuzatilgan, shuning uchun `isFollowedByMe` doim `true`.
 */
async function attachFollowedStats(
  statsService: AuthorStatsService,
  authors: Author[],
  userId: string,
): Promise<void> {
  if (!authors.length) {
    return;
  }
  const stats = await statsService.forAuthors(authors.map((author) => author.id));
  for (const author of authors) {
    Object.assign(author, stats.get(author.id), { isFollowedByMe: true });
  }
}
