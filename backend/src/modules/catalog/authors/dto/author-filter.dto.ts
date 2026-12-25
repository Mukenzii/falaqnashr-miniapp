import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationDto } from '@common/dto';
import { AuthorSort } from '../author-sort.enum';

/**
 * `GET /authors` parametrlari.
 *
 * `sort` oq ro'yxatda: noma'lum qiymat 400 beradi (loyihadagi
 * `forbidNonWhitelisted` qoidasi bilan bir xil ruh).
 */
export class AuthorFilterDto extends PaginationDto {
  @ApiPropertyOptional({ enum: AuthorSort, description: 'Berilmasa — standart tartib' })
  @IsOptional()
  @IsEnum(AuthorSort)
  sort?: AuthorSort;
}
