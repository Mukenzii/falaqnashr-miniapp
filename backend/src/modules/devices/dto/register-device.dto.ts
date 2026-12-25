import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, Length } from 'class-validator';
import { DevicePlatform } from '../device-platform.enum';

export class RegisterDeviceDto {
  @ApiProperty({
    description: 'Barqaror qurilma identifikatori (klient generatsiya qiladi)',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  @IsString()
  @Length(8, 200)
  deviceId: string;

  @ApiPropertyOptional({
    description: 'Envelope-shifrlash uchun qurilma public key (PEM/base64)',
  })
  @IsOptional()
  @IsString()
  publicKey?: string;

  @ApiPropertyOptional({ enum: DevicePlatform })
  @IsOptional()
  @IsEnum(DevicePlatform)
  platform?: DevicePlatform;

  @ApiPropertyOptional({
    description: 'Qurilma modeli — "Qurilmalarim" ro\'yxatida ko\'rinadi (B9)',
    example: 'iPhone 13',
  })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  model?: string;

  @ApiPropertyOptional({ description: 'FCM push tokeni' })
  @IsOptional()
  @IsString()
  fcmToken?: string;
}
