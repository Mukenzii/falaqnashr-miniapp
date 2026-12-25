import { ApiProperty } from '@nestjs/swagger';

/**
 * Swagger uchun yagona muvaffaqiyatli javob o'rami (TransformInterceptor mosi).
 * `data` maydoni `ApiOkData()` dekoratori orqali aniq modelga almashtiriladi.
 */
export class ApiResponseDto {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty({ example: 200 })
  statusCode: number;

  @ApiProperty({ example: 'OK' })
  message: string;

  @ApiProperty({ example: '2026-06-08T04:51:47.776Z' })
  timestamp: string;

  @ApiProperty({ example: '/api/v1/auth/otp/verify' })
  path: string;
}

/**
 * Swagger uchun yagona xato javob o'rami (AllExceptionsFilter mosi).
 */
export class ApiErrorResponseDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({ example: 400 })
  statusCode: number;

  @ApiProperty({ example: "Tasdiqlash kodi noto'g'ri" })
  message: string;

  @ApiProperty({
    required: false,
    description: "Validatsiya xatolari ro'yxati (bo'lsa)",
    example: ['phone must be a valid Uzbekistan number, e.g. +998901234567'],
  })
  errors?: unknown;

  @ApiProperty({ example: '2026-06-08T04:51:47.776Z' })
  timestamp: string;

  @ApiProperty({ example: '/api/v1/auth/otp/verify' })
  path: string;
}
