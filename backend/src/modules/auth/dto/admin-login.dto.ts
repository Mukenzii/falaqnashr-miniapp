import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** Admin panel kirishi (email + parol). */
export class AdminLoginDto {
  @ApiProperty({ example: 'admin@falaq.uz' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'kuchli_parol_123' })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @ApiPropertyOptional({ description: 'Qurilma identifikatori (sessiya nazorati)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  deviceId?: string;
}
