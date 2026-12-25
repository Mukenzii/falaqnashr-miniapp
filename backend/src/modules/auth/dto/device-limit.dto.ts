import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsString, IsUUID, Length } from 'class-validator';

/** `409 DEVICE_LIMIT` dan keyin: qaysi qurilma(lar) chiqarilsin (B9). */
export class ResolveDeviceLimitDto {
  @ApiProperty({
    description: '`409 DEVICE_LIMIT` javobidagi `details.ticket` (5 daqiqa, bir martalik)',
  })
  @IsString()
  @Length(20, 200)
  ticket: string;

  @ApiProperty({
    description: 'Chiqariladigan qurilmalar — `details.devices[].sessionId`',
    type: [String],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsUUID('4', { each: true })
  signOutSessionIds: string[];
}
