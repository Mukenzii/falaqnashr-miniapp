import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public, ResponseMessage, Roles } from '@common/decorators';
import { Role } from '@common/enums';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { ReviewsService } from './reviews.service';
import {
  AdminReviewDto,
  AdminReviewFilterDto,
  ModerateReviewDto,
  ReplyReviewDto,
  ReviewDto,
  ReviewSummaryDto,
  ReviewsQueryDto,
  UpsertReviewDto,
} from './dto/review.dto';

@ApiTags('reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @ApiOperation({
    summary: 'Sharhlar xulosasi (ommaviy)',
    description:
      '`ratingCount` — barcha baholar, `reviewCount` — matn yozilganlari: ' +
      "baho matnsiz ham qo'yiladi. `distribution` — **foizda**.",
  })
  @ApiOkData(ReviewSummaryDto)
  @Public()
  @Get('books/:bookId/reviews/summary')
  summary(@Param('bookId', ParseUUIDPipe) bookId: string) {
    return this.reviews.summaryForBook(bookId);
  }

  @ApiOperation({
    summary: 'Kitob sharhlari (ommaviy, sahifalangan)',
    description:
      "Token bilan so'ralsa, o'z sharhi 1-sahifaning birinchi elementi bo'ladi — " +
      "`rating` filtri berilganda esa bu qoida qo'llanmaydi. " +
      '`sort`: newest (standart) | oldest | rating_high | rating_low ' +
      '(`helpful` — "Foydali" bandi bilan qo\'shiladi).',
  })
  @ApiOkPaginated(ReviewDto)
  @Public()
  @Get('books/:bookId/reviews')
  list(
    @Param('bookId', ParseUUIDPipe) bookId: string,
    @Query() query: ReviewsQueryDto,
    @CurrentUser('id') userId?: string,
  ) {
    return this.reviews.listForBook(bookId, query, userId);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Sharh yuborish/yangilash (har kitobga bitta)',
    description:
      "Reyting 1–5 + ixtiyoriy matn. Faqat kitobni o'qib/eshitib tugatgandan " +
      "keyin (403 — tugatilmagan bo'lsa). Kitob avgRating darhol yangilanadi.",
  })
  @ApiOkData(ReviewDto)
  @Put('books/:bookId/reviews/my')
  @ResponseMessage('common.ok')
  upsert(
    @CurrentUser('id') userId: string,
    @Param('bookId', ParseUUIDPipe) bookId: string,
    @Body() dto: UpsertReviewDto,
  ) {
    return this.reviews.upsert(userId, bookId, dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "O'z sharhini o'chirish" })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Delete('books/:bookId/reviews/my')
  @ResponseMessage('common.deleted')
  async removeOwn(
    @CurrentUser('id') userId: string,
    @Param('bookId', ParseUUIDPipe) bookId: string,
  ) {
    await this.reviews.removeOwn(userId, bookId);
    return null;
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Admin: barcha sharhlar (moderatsiya)',
    description:
      '`status` bilan filtrlanadi (`PENDING`/`APPROVED`/`REJECTED`). ' +
      'Javobda moderatsiya maydonlari va `userId` bor — ommaviy ro‘yxatda ular yo‘q.',
  })
  @ApiOkPaginated(AdminReviewDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get('reviews')
  listAdmin(@Query() filter: AdminReviewFilterDto) {
    return this.reviews.listAdmin(filter);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Admin: sharhni tasdiqlash yoki yashirish',
    description:
      '`REJECTED` — sharh ilovada ko‘rinmaydi va kitob bahosiga kirmaydi (`adminReply` saqlanadi). ' +
      '`APPROVED` — ko‘rinadi va birinchi marta tasdiqlanganda sharh egasiga +15 yong‘oq beriladi ' +
      '(matn `earnRules[REVIEW].params.minChars` dan uzun bo‘lsa). Bir xil holatni qayta yuborish — `200`.',
  })
  @ApiOkData(AdminReviewDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Patch('admin/reviews/:id/moderation')
  @ResponseMessage('review.moderation_saved')
  moderate(
    @CurrentUser('id') adminId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModerateReviewDto,
  ) {
    return this.reviews.moderate(id, adminId, dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Admin: sharhga javob berish / javobni yangilash',
    description:
      "Javob ommaviy sharhlar ro'yxatida hammaga ko'rinadi (`adminReply`). " +
      'Birinchi javobda sharh egasiga in-app + push bildirishnoma (REVIEW_REPLY) ketadi.',
  })
  @ApiOkData(ReviewDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Put('reviews/:id/reply')
  @ResponseMessage('review.reply_saved')
  reply(
    @CurrentUser('id') adminId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplyReviewDto,
  ) {
    return this.reviews.reply(id, adminId, dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Admin: sharhdagi javobni o'chirish" })
  @ApiOkData(ReviewDto)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Delete('reviews/:id/reply')
  @ResponseMessage('common.deleted')
  removeReply(@Param('id', ParseUUIDPipe) id: string) {
    return this.reviews.removeReply(id);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: "Admin: sharhni o'chirish (moderatsiya)" })
  @ApiOkData(undefined, { description: "O'chirildi (data: null)" })
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Delete('reviews/:id')
  @ResponseMessage('common.deleted')
  async removeById(@Param('id', ParseUUIDPipe) id: string) {
    await this.reviews.removeById(id);
    return null;
  }
}
