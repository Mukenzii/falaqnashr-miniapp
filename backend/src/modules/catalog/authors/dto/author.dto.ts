import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BaseResponseDto } from '@common/swagger';
import { LocalizedTextDto } from '@common/localization';

export class AuthorDto extends BaseResponseDto {
  @ApiProperty({ type: LocalizedTextDto })
  name: LocalizedTextDto;

  @ApiPropertyOptional({ type: LocalizedTextDto, nullable: true })
  bio: LocalizedTextDto | null;

  @ApiPropertyOptional({ nullable: true })
  photoUrl: string | null;

  @ApiProperty({ example: true })
  isActive: boolean;

  // ── Statistika (BACKEND_API.md §3.23) ──────────────────────────
  // `GET /authors`, `GET /authors/:id` va `GET /me/followed-authors`
  // har doim qaytaradi — ilova va adminka mijozlari shu sxemadan
  // generatsiya qilinadi.

  @ApiProperty({ description: 'Nashr qilingan kitoblar soni' })
  bookCount: number;

  @ApiProperty({ description: 'Shulardan audio nashri borlari' })
  audioBookCount: number;

  @ApiPropertyOptional({ nullable: true, description: "Kitoblari bahosining o'rtachasi" })
  avgRating: number | null;

  @ApiProperty({ description: 'Muallif kitoblarini ochgan unikal foydalanuvchilar' })
  readersCount: number;

  @ApiProperty() followersCount: number;

  @ApiProperty({ description: "Tokensiz so'rovda doim `false`" })
  isFollowedByMe: boolean;
}
