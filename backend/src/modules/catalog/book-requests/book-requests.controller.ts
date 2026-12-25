import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ResponseMessage } from '@common/decorators';
import { ApiOkData } from '@common/swagger';
import { BookRequestsService } from './book-requests.service';
import { CreateBookRequestDto } from './dto/book-request.dto';

/** Foydalanuvchi kitob so'raydi (BACKEND_API §3.22). */
@ApiTags('catalog')
@ApiBearerAuth('access-token')
@Controller('book-requests')
export class BookRequestsController {
  constructor(private readonly requests: BookRequestsService) {}

  @ApiOperation({
    summary: 'Kitob so‘rash',
    description:
      'So‘rov normallashtirilgan matn bo‘yicha guruhlanadi: bir kitobning turli ' +
      'yozilishlari (apostrof, kirill, tinish belgilari) bitta ish bo‘lib ko‘rinadi. ' +
      'Bir odam ikki marta so‘rasa, guruh sanog‘i oshmaydi.',
  })
  @ApiOkData()
  @Post()
  @ResponseMessage('catalog.book_request_created')
  create(@CurrentUser('id') userId: string, @Body() dto: CreateBookRequestDto) {
    return this.requests.create(userId, dto);
  }
}
