import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** Yangi ADMIN yaratish (faqat SUPER_ADMIN). */
export class CreateAdminDto {
  @ApiProperty({ example: 'kontent@falaq.uz' })
  @IsEmail()
  @MaxLength(160)
  email: string;

  @ApiProperty({ description: 'Kamida 8 belgi', example: 'kuchli_parol_123' })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @ApiProperty({ example: 'Kontent Admin' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

/** ADMIN'ni yangilash — barcha maydon ixtiyoriy (parol berilsa almashtiriladi). */
export class UpdateAdminDto {
  @ApiPropertyOptional({ example: 'Kontent Admin' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName?: string;

  @ApiPropertyOptional({ description: 'Yangi parol (kamida 8 belgi)' })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password?: string;

  @ApiPropertyOptional({ description: 'false — kirish bloklanadi' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
