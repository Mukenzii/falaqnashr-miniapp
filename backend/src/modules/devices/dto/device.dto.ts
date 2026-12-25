import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BaseResponseDto } from '@common/swagger';
import { DevicePlatform } from '../device-platform.enum';

/** Qurilma javob modeli. Maxfiy `fcmToken` qaytarilmaydi. */
export class DeviceDto extends BaseResponseDto {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
  deviceId: string;

  @ApiPropertyOptional({ enum: DevicePlatform, nullable: true })
  platform: DevicePlatform | null;

  @ApiProperty({ description: 'Public key sozlanganmi', example: true })
  hasPublicKey: boolean;

  @ApiPropertyOptional({ nullable: true, example: '2026-06-09T10:00:00.000Z' })
  lastSeenAt: Date | null;

  @ApiPropertyOptional({ nullable: true, example: 'iPhone 13' })
  model: string | null;

  @ApiProperty({ description: "So'rov yuborayotgan qurilma (B9)", example: true })
  current: boolean;

  @ApiProperty({
    description: 'Faol sessiyasi bor — qurilma limitiga sanaladi (B9)',
    example: true,
  })
  signedIn: boolean;
}
