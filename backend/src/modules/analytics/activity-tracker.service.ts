import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * Foydalanuvchi faolligini kun bo'yicha belgilaydi (B14).
 *
 * Token juftligi berilganda chaqiriladi — login, refresh va grace-refresh.
 * Access token 15 daqiqa yashaydi, ya'ni ilova ochilgan har kuni kamida
 * bitta refresh bo'ladi. Tarix shu signal bilan (`refresh_tokens.created_at`)
 * migratsiyada to'ldirilgan, shuning uchun yangi va eski kunlar bir xil
 * ta'rifga ega.
 *
 * Xato **yutiladi**: statistika uchun login yiqilmasin.
 */
@Injectable()
export class ActivityTracker {
  private readonly logger = new Logger(ActivityTracker.name);

  constructor(private readonly dataSource: DataSource) {}

  async touch(userId: string): Promise<void> {
    try {
      await this.dataSource.query(
        `INSERT INTO user_activity_days (user_id, day)
         VALUES ($1, (now() AT TIME ZONE 'Asia/Tashkent')::date)
         ON CONFLICT DO NOTHING`,
        [userId],
      );
    } catch (error) {
      this.logger.warn(`Faollik kuni yozilmadi (${userId}): ${(error as Error).message}`);
    }
  }
}
