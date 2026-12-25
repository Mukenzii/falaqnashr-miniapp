import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';
import { DeviceLimitMode } from '../device-limit.service';

export class TelegramLoginDto {
  @ApiProperty({
    description:
      'Telegram Mini App `Telegram.WebApp.initData`, sent unmodified (query string). ' +
      'The server verifies the signature with the bot token; never send `initDataUnsafe`.',
    example: 'query_id=AAH...&user=%7B%22id%22%3A987654321...%7D&auth_date=1797595200&hash=...',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  initData: string;

  @ApiPropertyOptional({
    description: 'Stable device identifier (8–200 characters, same as in POST /devices)',
  })
  @IsOptional()
  @IsString()
  @Length(8, 200)
  deviceId?: string;

  @ApiPropertyOptional({
    description:
      'Whether to create a new account when this Telegram account is not linked yet. ' +
      '`false` creates nothing and returns `404 TELEGRAM_NOT_LINKED`, so the Mini App can ask ' +
      '"do you already have an account?", sign the user in with phone OTP and then call ' +
      '`POST /auth/link/telegram` (purchases and subscription stay on the old account). ' +
      'Default: `true`.',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  createIfMissing?: boolean;

  @ApiPropertyOptional({
    description:
      'Traffic source: the campaign code (Mini App `start_param`). ' +
      'Stored only on a **new** account; an invalid value is silently dropped.',
    example: 'instagram-dekabr',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  source?: string;

  @ApiPropertyOptional({
    enum: DeviceLimitMode,
    description:
      'When the device limit is reached: `ASK` returns `409 DEVICE_LIMIT` with the device list; ' +
      'omitted or `REPLACE_OLDEST` silently signs out the oldest device.',
  })
  @IsOptional()
  @IsEnum(DeviceLimitMode)
  onDeviceLimit?: DeviceLimitMode;
}

export class TelegramLinkDto {
  @ApiProperty({ description: 'Telegram Mini App `Telegram.WebApp.initData` (unmodified)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  initData: string;
}
