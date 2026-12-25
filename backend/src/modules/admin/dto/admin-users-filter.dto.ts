import { IsBoolean, IsDateString, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { PaginationDto } from '@common/dto';
import { AuthProvider } from '@common/enums';

export enum UserSortBy {
  CREATED_AT = 'createdAt',
  FULL_NAME = 'fullName',
  PHONE = 'phone',
}

export enum SortOrder {
  ASC = 'ASC',
  DESC = 'DESC',
}

export class AdminUsersFilterDto extends PaginationDto {
  @IsOptional()
  @Transform(({ obj, key }) => {
    const raw = obj[key];
    if (raw === 'true' || raw === true) return true;
    if (raw === 'false' || raw === false) return false;
    return undefined;
  })
  @IsBoolean()
  hasSubscription?: boolean;

  @IsOptional()
  @IsEnum(AuthProvider)
  authProvider?: AuthProvider;

  /**
   * Manba kodi bo'yicha (`traffic_sources.code`).
   *
   * `none` — manbasi yo'qlar (eski foydalanuvchilar va to'g'ridan
   * do'kondan kelganlar): marketing "qancha odam havolasiz keldi"
   * degan savolga javob olishi kerak.
   */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  source?: string;

  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @IsOptional()
  @IsEnum(UserSortBy)
  sortBy?: UserSortBy = UserSortBy.CREATED_AT;

  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder = SortOrder.DESC;
}
