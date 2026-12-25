import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Muallif sahifasidagi raqamlar (BACKEND_API.md §3.23, content.md §9). */
export class AuthorStatsDto {
  @ApiProperty({ description: 'Nashr qilingan kitoblar soni' })
  bookCount: number;

  @ApiProperty({ description: 'Shulardan audio nashri borlari' })
  audioBookCount: number;

  @ApiPropertyOptional({ nullable: true, description: "Kitoblari bahosining o'rtachasi" })
  avgRating: number | null;

  @ApiProperty({ description: 'Muallif kitoblarini ochgan unikal foydalanuvchilar' })
  readersCount: number;

  @ApiProperty() followersCount: number;
}

/** `POST`/`DELETE /authors/:id/follow` javobi. */
export class AuthorFollowDto {
  @ApiProperty() followersCount: number;
  @ApiProperty() isFollowedByMe: boolean;
}
