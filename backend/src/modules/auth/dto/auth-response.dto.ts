import { ApiProperty } from '@nestjs/swagger';
import { Role } from '@common/enums';

export class TokenPairDto {
  @ApiProperty({ description: 'Access token (qisqa muddatli)', example: 'eyJhbGciOi...' })
  accessToken: string;

  @ApiProperty({ description: 'Refresh token (uzoq muddatli)', example: 'eyJhbGciOi...' })
  refreshToken: string;
}

export class AuthUserDto {
  @ApiProperty({ format: 'uuid', example: '3f4a2b1c-...' })
  id: string;

  @ApiProperty({ nullable: true, example: 'Mirjalol Qosimov' })
  fullName: string | null;

  @ApiProperty({ nullable: true, example: '+998901234567' })
  phone: string | null;

  @ApiProperty({ enum: Role, example: Role.USER })
  role: Role;
}

export class AuthResultDto {
  @ApiProperty({ type: AuthUserDto })
  user: AuthUserDto;

  @ApiProperty({ type: TokenPairDto })
  tokens: TokenPairDto;

  @ApiProperty({
    example: false,
    description:
      "Foydalanuvchi aynan shu so'rovda yaratildi (`otp/verify`, `google`, `apple`). " +
      'Keyingi kirishlarda va `device-limit/resolve` da `false`. Meta "Complete Registration" eventi uchun.',
  })
  isNewUser: boolean;
}

export class OtpRequestResultDto {
  @ApiProperty({ example: '+998901234567' })
  phone: string;

  @ApiProperty({ description: 'Kod amal qilish muddati (sekund)', example: 300 })
  expiresIn: number;

  @ApiProperty({
    required: false,
    description: "Faqat demo rejimda qaytadi (productionda bo'lmaydi)",
    example: '123456',
  })
  code?: string;
}
