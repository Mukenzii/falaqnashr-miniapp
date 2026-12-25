import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { BookFilterDto } from './book-filter.dto';
import { BookStatus } from '../book-status.enum';

/** Admin kitob ro'yxati filtri — ommaviy filtr ustiga `status` (har holat). */
export class AdminBookFilterDto extends BookFilterDto {
  @ApiPropertyOptional({ enum: BookStatus, description: "Holat bo'yicha filtr" })
  @IsOptional()
  @IsEnum(BookStatus)
  status?: BookStatus;
}
