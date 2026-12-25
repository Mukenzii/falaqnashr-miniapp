import { DeviceLimitMode } from '../device-limit.service';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, Length, Matches } from 'class-validator';
import { UZ_PHONE_REGEX } from './request-otp.dto';

export class VerifyOtpDto {
  @ApiProperty({
    description: "OTP so'ralgan telefon raqami",
    example: '+998901234567',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s-]/g, '') : value))
  @IsString()
  @Matches(UZ_PHONE_REGEX, {
    message: 'phone must be a valid Uzbekistan number, e.g. +998901234567',
  })
  phone: string;

  @ApiProperty({ description: 'SMS orqali kelgan tasdiqlash kodi', example: '12345' })
  @IsString()
  @Length(4, 8)
  code: string;

  @ApiPropertyOptional({
    description:
      'Barqaror qurilma identifikatori (klient generatsiya qiladi, POST /devices bilan bir xil). ' +
      'UUID majburiy emas — har qanday 8–200 belgili barqaror string.',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  @IsOptional()
  @IsString()
  @Length(8, 200)
  deviceId?: string;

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
