import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

/** O'zbekiston raqami: +998 va 9 ta raqam (masalan +998901234567). */
export const UZ_PHONE_REGEX = /^\+998\d{9}$/;

export class RequestOtpDto {
  @ApiProperty({
    description: "O'zbekiston telefon raqami (E.164)",
    example: '+998901234567',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') : value))
  @IsString()
  @Matches(UZ_PHONE_REGEX, {
    message: 'phone must be a valid Uzbekistan number, e.g. +998901234567',
  })
  phone: string;

  @ApiPropertyOptional({
    description:
      "Ro'yxatdan o'tishda foydalanuvchi ismi. Tasdiqlangach yangi akkauntga " +
      "saqlanadi (mavjud foydalanuvchiga ta'sir qilmaydi).",
    example: 'Mirjalol Qosimov',
  })
  @IsOptional()
  @IsString()
  @Length(2, 120)
  fullName?: string;

  @ApiPropertyOptional({
    description:
      'Qayerdan kelgani — kampaniya havolasidagi `manba` (yoki `utm_source`) qiymati. ' +
      'Faqat **yangi** akkauntga yoziladi; noto‘g‘ri qiymat jimgina tashlanadi, ' +
      'ro‘yxatdan o‘tish to‘xtamaydi.',
    example: 'instagram-dekabr',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  source?: string;
}
