import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

/** Preview'ni bepul/pullik holatga o'tkazish (free → paid "flip"). */
export class PreviewAccessDto {
  @ApiProperty({
    description: '`true` — namuna pullik (kalit faqat litsenziya bilan); `false` — bepul',
  })
  @IsBoolean()
  locked: boolean;
}
