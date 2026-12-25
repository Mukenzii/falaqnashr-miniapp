import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, ValidateIf } from 'class-validator';
import { CONTENT_LOCALES, ContentLocale } from '@common/localization';
import { LeaderboardVisibility } from '@modules/gamification/user-gamification.entity';

const LEADERBOARD_VISIBILITY: readonly LeaderboardVisibility[] = ['PUBLIC', 'ANONYMOUS', 'HIDDEN'];

export class UpdateProfileDto {
  @ApiPropertyOptional({ description: "To'liq ism", example: 'Mirjalol Qosimov' })
  @IsOptional()
  @IsString()
  @Length(2, 120)
  fullName?: string;

  @ApiPropertyOptional({ description: 'Email', example: 'user@example.com' })
  @IsOptional()
  @IsEmail()
  @Length(3, 160)
  email?: string;

  @ApiPropertyOptional({
    description: 'Afzal til — push bildirishnomalar shu tilда keladi',
    enum: CONTENT_LOCALES,
    example: 'uz',
  })
  @IsOptional()
  @IsIn(CONTENT_LOCALES)
  language?: ContentLocale;

  @ApiPropertyOptional({
    description:
      'Viloyat kodi — ISO 3166-2:UZ (Qaror Q6). Ro‘yxat `app-config.regions` ' +
      'da; ilova **faqat kodni** yuboradi. Bo‘sh qoldirsa reytingda viloyat ' +
      'ko‘rsatilmaydi. Noma‘lum yoki ro‘yxatdan chiqarilgan kod — `400`.',
    example: 'UZ-SA',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Matches(/^[A-Z]{2}-[A-Z0-9]{1,3}$/, { message: 'regionCode: `UZ-SA` ko‘rinishida' })
  regionCode?: string | null;

  @ApiPropertyOptional({
    description:
      "Global reytingda qanday ko'rinish (§3.14): `PUBLIC` — ism bilan, " +
      '`ANONYMOUS` — «Kitobxon #4821», `HIDDEN` — global reytingda umuman ' +
      "chiqmaydi (do'stlar reytingida baribir ko'rinadi)",
    enum: LEADERBOARD_VISIBILITY,
  })
  @IsOptional()
  @IsIn(LEADERBOARD_VISIBILITY)
  leaderboardVisibility?: LeaderboardVisibility;
}
