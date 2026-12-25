import { DeviceLimitMode } from '../device-limit.service';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, Length, MaxLength } from 'class-validator';

export class AppleLoginDto {
  @ApiProperty({ description: 'Apple identity token (JWT — Sign in with Apple)' })
  @IsString()
  @IsNotEmpty()
  identityToken: string;

  @ApiPropertyOptional({
    description: 'Foydalanuvchi ismi (Apple faqat birinchi marta beradi)',
  })
  @IsOptional()
  @IsString()
  fullName?: string;

  @ApiPropertyOptional({
    description: 'Barqaror qurilma identifikatori (8–200 belgi, POST /devices bilan bir xil)',
  })
  @IsOptional()
  @IsString()
  @Length(8, 200)
  deviceId?: string;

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

  @ApiPropertyOptional({
    enum: DeviceLimitMode,
    description:
      "Qurilma limiti to'lganda: `ASK` — `409 DEVICE_LIMIT` va qurilmalar ro'yxati " +
      '(v2 ilova), yuborilmasa yoki `REPLACE_OLDEST` — eng eski qurilma jimgina chiqariladi (v1).',
  })
  @IsOptional()
  @IsEnum(DeviceLimitMode)
  onDeviceLimit?: DeviceLimitMode;
}
