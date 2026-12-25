import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { LocalizedText } from '@common/localization';
import { PaginationDto } from '@common/dto';
import { BookRequestStatus } from '../book-request.enum';

/** `POST /book-requests` (BACKEND_API §3.22). */
export class CreateBookRequestDto {
  @ApiProperty({ example: 'Ruhiyat ilmi kitobi', minLength: 2, maxLength: 200 })
  @IsString()
  @Length(2, 200)
  query: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** `GET /admin/book-requests` filtri (§5.1). */
export class AdminBookRequestFilterDto extends PaginationDto {
  @ApiPropertyOptional({ enum: BookRequestStatus })
  @IsOptional()
  @IsEnum(BookRequestStatus)
  status?: BookRequestStatus;

  @ApiPropertyOptional({ enum: ['requests', 'recent'], default: 'requests' })
  @IsOptional()
  @IsIn(['requests', 'recent'])
  sort?: 'requests' | 'recent';
}

/** `PATCH /admin/book-requests/:id` (§5.3). */
export class UpdateBookRequestDto {
  @ApiPropertyOptional({ enum: BookRequestStatus })
  @IsOptional()
  @IsEnum(BookRequestStatus)
  status?: BookRequestStatus;

  @ApiPropertyOptional({ nullable: true, description: '`PUBLISHED` da majburiy' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  bookId?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 500 })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(500)
  note?: string | null;
}

/** `POST /admin/book-requests/:id/merge` (§5.4). */
export class MergeBookRequestsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  sourceIds: string[];
}

/** So'ragan foydalanuvchi (§5.2). */
export class BookRequestItemDto {
  @ApiProperty() id: string;
  @ApiProperty() user: { id: string; fullName: string | null; phone: string | null };
  @ApiProperty() query: string;
  @ApiProperty({ nullable: true }) note: string | null;
  @ApiProperty() createdAt: Date;
}

/** Guruh (§5.1). */
export class BookRequestGroupDto {
  @ApiProperty() id: string;
  @ApiProperty() query: string;
  @ApiProperty({ description: 'Noyob foydalanuvchilar soni' }) requestCount: number;
  @ApiProperty() firstRequestedAt: Date;
  @ApiProperty() lastRequestedAt: Date;
  @ApiProperty({ enum: BookRequestStatus }) status: BookRequestStatus;
  @ApiProperty({ nullable: true }) book: { id: string; title: LocalizedText } | null;
  @ApiProperty({ nullable: true }) note: string | null;
  @ApiProperty({ nullable: true }) notifiedAt: Date | null;
  @ApiProperty() updatedAt: Date;

  @ApiPropertyOptional({ type: [BookRequestItemDto], description: 'Faqat tafsilotda (§5.2)' })
  requests?: BookRequestItemDto[];
}
