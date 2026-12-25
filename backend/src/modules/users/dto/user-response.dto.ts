import { ApiProperty } from '@nestjs/swagger';
import { AuthProvider, Role } from '@common/enums';

/** `/users/me` javobidagi foydalanuvchi modeli (Swagger hujjati uchun). */
export class UserDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ nullable: true, example: '+998901234567' })
  phone: string | null;

  @ApiProperty({
    nullable: true,
    description: 'Telefon OTP orqali tasdiqlangan vaqt',
    example: '2026-06-08T04:51:47.776Z',
  })
  phoneVerifiedAt: Date | null;

  @ApiProperty({ nullable: true, example: 'user@example.com' })
  email: string | null;

  @ApiProperty({ nullable: true, example: 'Mirjalol Qosimov' })
  fullName: string | null;

  @ApiProperty({ nullable: true, example: 'https://cdn.falaq.uz/avatars/...' })
  avatarUrl: string | null;

  @ApiProperty({ enum: AuthProvider, example: AuthProvider.PHONE })
  authProvider: AuthProvider;

  @ApiProperty({ enum: Role, example: Role.USER })
  role: Role;

  @ApiProperty({ example: 'uz', description: 'Afzal til (push bildirishnomalar)' })
  language: string;

  @ApiProperty({
    nullable: true,
    example: 'UZ-SA',
    description: 'Viloyat kodi — ISO 3166-2:UZ (Qaror Q6); `null` — tanlanmagan',
  })
  regionCode: string | null;

  @ApiProperty({
    required: false,
    nullable: true,
    example: 'Samarqand',
    description:
      'Joriy nom — `regions` sozlamasidan va **so‘rov tili** bo‘yicha. ' +
      'Profilda snapshot saqlanmaydi: nom tuzatilsa profil darhol yangisini ' +
      'ko‘rsatishi kerak. Faqat foydalanuvchining o‘z profili qaytaradigan ' +
      'endpointlarda bo‘ladi (`/users/me*`); adminka ro‘yxatlarida yo‘q.',
  })
  regionName?: string | null;

  @ApiProperty({ example: true })
  isActive: boolean;

  @ApiProperty({ nullable: true, example: 1998, description: "So'rovnoma (B12): tug'ilgan yil" })
  birthYear: number | null;

  @ApiProperty({ nullable: true, enum: ['MALE', 'FEMALE'], description: "So'rovnoma (B12)" })
  gender: string | null;

  @ApiProperty({
    nullable: true,
    example: 'instagram',
    description: '"Qayerdan eshitdingiz?" — `app-config.survey.heardFromOptions[].code`',
  })
  heardFrom: string | null;

  @ApiProperty({
    nullable: true,
    description:
      "So'rovnoma yuborilgan yoki o'tkazib yuborilgan payt. `null` — ilova so'rovnomani " +
      "ko'rsatadi (`app-config.survey.enabled` bo'lsa)",
  })
  surveyCompletedAt: Date | null;

  @ApiProperty({ example: '2026-06-08T04:51:47.776Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-06-08T04:51:47.776Z' })
  updatedAt: Date;

  @ApiProperty({
    example: [
      { provider: 'PHONE', identifier: '+998901234567' },
      { provider: 'GOOGLE', identifier: 'user@gmail.com' },
    ],
    description: "Bog'langan akkauntlar ro'yxati",
    required: false,
  })
  linkedAccounts?: Array<{ provider: string; identifier: string }>;

  @ApiProperty({
    required: false,
    description: 'Tizim tomonidan test akkauntlar uchun qaytariladi',
  })
  isReviewer?: boolean;
}
