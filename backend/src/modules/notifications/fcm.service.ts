import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JWT } from 'google-auth-library';

/**
 * Push yuborish natijasi:
 * - `sent` — muvaffaqiyatli yuborildi;
 * - `invalid-token` — token endi yaroqsiz (ilova o'chirilgan/UNREGISTERED),
 *   chaqiruvchi uni DB'dan tozalashi kerak;
 * - `error` — vaqtinchalik/tizim xatosi (auth, 5xx, tarmoq), token saqlanadi.
 */
export type FcmSendResult = 'sent' | 'invalid-token' | 'error';

/**
 * Firebase Cloud Messaging (HTTP v1) orqali push yuborish. Service account
 * JSON `FCM_SERVICE_ACCOUNT` (base64) env'dan olinadi; berilmagan bo'lsa push
 * o'chiq — faqat log (in-app bildirishnomalar baribir saqlanadi).
 * `google-auth-library` allaqachon loyihada bor — yangi bog'liqlik yo'q.
 */
@Injectable()
export class FcmService {
  private readonly logger = new Logger(FcmService.name);
  private readonly client: JWT | null = null;
  private readonly projectId: string = '';

  constructor(config: ConfigService) {
    const raw = config.get<string>('notifications.fcmServiceAccount');
    if (!raw) {
      this.logger.warn("FCM_SERVICE_ACCOUNT berilmagan — push o'chiq (in-app ishlayveradi).");
      return;
    }
    try {
      const sa = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')) as {
        project_id: string;
        client_email: string;
        private_key: string;
      };
      this.projectId = sa.project_id;
      this.client = new JWT({
        email: sa.client_email,
        key: sa.private_key,
        scopes: ['https://www.googleapis.com/auth/firebase.messaging'],
      });
    } catch {
      this.logger.error("FCM_SERVICE_ACCOUNT yaroqsiz (base64 JSON kutiladi) — push o'chiq.");
    }
  }

  get configured(): boolean {
    return this.client !== null;
  }

  /**
   * Bitta qurilmaga push yuboradi (best-effort — xato yutiladi va loglanadi;
   * yaroqsiz token butun oqimni buzmasligi kerak). Natija tokenni tozalash
   * kerakligini bildiradi ({@link FcmSendResult}).
   */
  async sendToToken(
    token: string,
    title: string,
    body: string,
    data?: Record<string, string>,
  ): Promise<FcmSendResult> {
    if (!this.client) {
      return 'error';
    }
    try {
      const { token: accessToken } = await this.client.getAccessToken();
      const res = await fetch(
        `https://fcm.googleapis.com/v1/projects/${this.projectId}/messages:send`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token,
              notification: { title, body },
              data,
              apns: {
                payload: {
                  aps: { sound: 'default' },
                },
              },
              android: {
                notification: { sound: 'default' },
              },
            },
          }),
        },
      );
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        // UNREGISTERED/NOT_FOUND — ilova o'chirilgan, kutilgan holat: token
        // tozalanadi, log darajasi debug (broadcast'da toshqin bo'lmasligi uchun).
        if (this.isInvalidTokenResponse(res.status, detail)) {
          this.logger.debug(`FCM token yaroqsiz — tozalanadi (HTTP ${res.status}).`);
          return 'invalid-token';
        }
        // Haqiqiy xato (auth, payload, 5xx, kvota...) — diagnostika uchun warn.
        this.logger.warn(`FCM yuborish xatosi: HTTP ${res.status} — ${detail.slice(0, 600)}`);
        return 'error';
      }
      return 'sent';
    } catch (err) {
      this.logger.warn(`FCM yuborish xatosi: ${err instanceof Error ? err.message : err}`);
      return 'error';
    }
  }

  /**
   * Javob tokenning o'zi yaroqsizligini bildiradimi? FCM HTTP v1 bunday holatda
   * 404 `UNREGISTERED`/`NOT_FOUND` yoki 400 `INVALID_ARGUMENT` qaytaradi.
   */
  private isInvalidTokenResponse(status: number, body: string): boolean {
    if (status === 404) {
      return true;
    }
    if (status === 400) {
      return /UNREGISTERED|INVALID_ARGUMENT/.test(body);
    }
    return false;
  }
}
