import { PartialType } from '@nestjs/swagger';
import { CreateBookDto } from './create-book.dto';

/**
 * Barcha maydonlar ixtiyoriy. `editions` berilsa — formatlar to'liq almashtiriladi.
 * Relation ID massivlari berilsa — mos bog'lanish to'liq almashtiriladi.
 */
export class UpdateBookDto extends PartialType(CreateBookDto) {}
