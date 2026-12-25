import { ApiProperty } from '@nestjs/swagger';

/** `POST /admin/uploads` javobi (ADMIN_API.md §1.8). */
export class UploadResponseDto {
  @ApiProperty({ example: 'https://cdn.falaq.uz/v2/badges/9f2c1b7e.svg' })
  url: string;

  @ApiProperty({ example: 'moon.svg', description: 'Yuklangan faylning asl nomi' })
  name: string;

  @ApiProperty({
    example: 1834,
    description: 'Saqlangan faylning bayt hajmi (qayta kodlangandan keyin)',
  })
  size: number;

  @ApiProperty({ example: 'image/svg+xml' })
  mimeType: string;
}
