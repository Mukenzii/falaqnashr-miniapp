/**
 * Barcha muvaffaqiyatli javoblar uchun yagona format.
 */
export interface ApiResponse<T> {
  success: true;
  statusCode: number;
  message: string;
  data: T;
  timestamp: string;
  path: string;
}

/**
 * Barcha xato javoblari uchun yagona format.
 */
export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  message: string;
  /**
   * Mashina o'qiydigan sabab kodi: `SESSION_REPLACED` (boshqa qurilmadan
   * kirilgani uchun sessiya bekor qilindi), `DEVICE_LIMIT` (qurilmalar
   * soni to'ldi, B9) va boshqalar.
   */
  code?: string;
  /** Kodga tegishli qo'shimcha ma'lumot (faqat `code` bilan birga). */
  details?: unknown;
  errors?: unknown;
  timestamp: string;
  path: string;
}
