import { ApiProperty } from '@nestjs/swagger';

/** BaseEntity'dan meros ustunlar — resurs javob DTO'lari shundan voris oladi. */
export class BaseResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: '2026-06-08T04:51:47.776Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-06-08T04:51:47.776Z' })
  updatedAt: Date;
}
