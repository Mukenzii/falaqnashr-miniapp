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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public, ResponseMessage, Roles } from '@common/decorators';
import { AuthenticatedUser } from '@common/interfaces';
import { Role } from '@common/enums';
import { PaginationDto } from '@common/dto';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { MAX_IMAGE_BYTES } from '@storage';
import { AuthorsService } from './authors.service';
import { CreateAuthorDto } from './dto/create-author.dto';
import { UpdateAuthorDto } from './dto/update-author.dto';
import { AuthorDto } from './dto/author.dto';
import { AuthorFilterDto } from './dto/author-filter.dto';
import { AuthorFollowDto } from './dto/author-stats.dto';
import { AuthorStatsService } from './author-stats.service';
import { Author } from './author.entity';

@ApiTags('authors')
@Controller('authors')
export class AuthorsController {
  constructor(
    private readonly authorsService: AuthorsService,
    private readonly stats: AuthorStatsService,
  ) {}

  @ApiOperation({
    summary: "Mualliflar ro'yxati (ommaviy, qidiruv bilan)",
    description:
      "`sort=popular` — avval adminning pinlangan mualliflari, keyin o'quvchilar " +
      'soni bo‘yicha. Berilmasa standart tartib (adminka ro‘yxati ham shu yerdan).',
  })
  @ApiOkPaginated(AuthorDto)
  @Public()
  @Get()
  async list(@Query() filter: AuthorFilterDto, @CurrentUser() user?: AuthenticatedUser) {
    const page = await this.authorsService.findPublicAuthors(filter, filter.sort);
    await this.attachStats(page.items, user);
    return page;
  }

  @ApiOperation({
    summary: 'Bitta muallif',
    description: 'Statistika bilan; token bo‘lsa `isFollowedByMe` ham qo‘shiladi.',
  })
  @ApiOkData(AuthorDto)
  @Public()
  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user?: AuthenticatedUser) {
    const author = await this.authorsService.findById(id);
    await this.attachStats([author], user);
    return author;
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Muallifni kuzatish' })
  @ApiOkData(AuthorFollowDto)
  @Post(':id/follow')
  @ResponseMessage('common.ok')
  follow(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.authorsService.follow(userId, id);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Kuzatishni bekor qilish' })
  @ApiOkData(AuthorFollowDto)
  @Delete(':id/follow')
  @ResponseMessage('common.ok')
  unfollow(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.authorsService.unfollow(userId, id);
  }

  /**
   * Statistikani muallif obyektlariga biriktiradi (joyida).
   *
   * Butun sahifa uchun bitta so'rovlar to'plami — har muallif uchun
   * alohida hisoblansa N+1 bo'lardi.
   */
  private async attachStats(authors: Author[], user?: AuthenticatedUser): Promise<void> {
    if (!authors.length) {
      return;
    }
    const ids = authors.map((author) => author.id);
    const [stats, followed] = await Promise.all([
      this.stats.forAuthors(ids),
      user ? this.stats.followedBy(user.id, ids) : Promise.resolve(new Set<string>()),
    ]);

    for (const author of authors) {
      Object.assign(author, stats.get(author.id), {
        // Tokensiz so'rovda maydon baribir bo'ladi (`false`) — javob
        // shakli kirgan-kirmaganiga qarab o'zgarmasin.
        isFollowedByMe: followed.has(author.id),
      });
    }
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Muallif qo'shish (admin)" })
  @ApiOkData(AuthorDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post()
  @ResponseMessage('common.created')
  create(@Body() dto: CreateAuthorDto) {
    return this.authorsService.create(dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Muallifni yangilash (admin)' })
  @ApiOkData(AuthorDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Patch(':id')
  @ResponseMessage('common.updated')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAuthorDto) {
    return this.authorsService.update(id, dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Muallif rasmini yuklash (admin)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  @ApiOkData(AuthorDto, { description: 'Rasm yuklangan muallif' })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post(':id/photo')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES } }))
  @ResponseMessage('common.updated')
  uploadPhoto(@Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File) {
    return this.authorsService.setPhoto(id, file);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Muallifni o'chirish (admin, soft-delete)" })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Delete(':id')
  @ResponseMessage('common.deleted')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.authorsService.remove(id);
    return null;
  }
}
