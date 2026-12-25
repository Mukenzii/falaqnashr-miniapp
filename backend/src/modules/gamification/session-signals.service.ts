import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { hasSignal } from './anti-cheat-flags';
import { SessionSignalFacts, detectSessionSignals } from './anti-cheat-signals';
import { dayKeyStart, nextDayKey, toDayKey } from './day-key';
import { GamificationSettingsService } from './gamification-settings.service';

/** Bitta qurilmada necha akkaunt borligini qancha orqaga qarab sanaymiz. */
const DEVICE_WINDOW_DAYS = 30;

/**
 * Anti-cheat signallarini sessiyaga yozadi (`moderation.md` §3.7.1).
 *
 * Nega sessiya **yopilganda**: qoidalarning yarmi kun va qurilma
 * bo'yicha yig'ma so'rov talab qiladi (faol soatlar, bir qurilmadagi
 * akkauntlar, kesishgan sessiyalar). Har heartbeat'da baholash shu
 * yig'malarni daqiqada bir marta qaytarardi; sessiya esa bir marta
 * yopiladi. Yopilish ikki yo'ldan keladi — ilovaning `end` i va
 * `closeIdleSessions` — ikkalasi ham `finalizeSession` ga tushadi,
 * shuning uchun chaqiruv joyi bitta.
 *
 * Signal **faqat bayroq** qo'yadi: yong'oq avtomatik olinmaydi,
 * foydalanuvchi bloklanmaydi. Qaror operatorda (§3).
 */
@Injectable()
export class SessionSignalsService {
  private readonly logger = new Logger(SessionSignalsService.name);

  constructor(
    private readonly settings: GamificationSettingsService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Yopilgan sessiyani baholaydi va signallarni yozadi.
   *
   * Xato **yutiladi**: bu yakuniy qadam va u yiqilsa foydalanuvchining
   * `end` so'rovi (yoki butun idle-skaner davri) xato qaytarardi,
   * holbuki vaqt va yong'oq allaqachon hisoblangan. Nosozlik
   * loglanadi — signal keyingi sessiyada baribir chiqadi.
   */
  async evaluate(sessionId: string): Promise<string[]> {
    try {
      const rules = await this.settings.getAntiCheat();
      const facts = await this.facts(sessionId);
      if (!facts) {
        return [];
      }

      const signals = detectSessionSignals(facts, rules);
      if (!signals.length) {
        return [];
      }

      await this.append(sessionId, signals);
      this.logger.log(`Sessiya signallari (${sessionId}): ${signals.join(', ')}`);
      return signals;
    } catch (error) {
      this.logger.error(
        `Sessiya signallari baholanmadi (${sessionId}): ${(error as Error).message}`,
      );
      return [];
    }
  }

  /**
   * Bayroqlarni qo'shadi va kerak bo'lsa operator navbatini ochadi.
   *
   * `review_status` **faqat signal** bilan `OPEN` bo'ladi: sabab
   * (`REASON`) operator qarorini talab qilmaydi. Allaqachon hal
   * qilingan sessiya qayta ochilmaydi — admin qarori avtomatik
   * bekor bo'lmasin.
   */
  async append(sessionId: string, codes: readonly string[]): Promise<void> {
    if (!codes.length) {
      return;
    }
    await this.dataSource.query(
      `UPDATE activity_sessions
          SET flags = (SELECT array_agg(DISTINCT f) FROM unnest(flags || $2::text[]) AS f),
              review_status = CASE
                WHEN review_status IS NULL AND $3::boolean THEN 'OPEN'
                ELSE review_status
              END,
              updated_at = now()
        WHERE id = $1::uuid AND NOT ($2::text[] <@ flags)`,
      [sessionId, [...codes], hasSignal(codes)],
    );
  }

  /**
   * Qoidalar uchun kerakli faktlar — **bitta** so'rovda.
   *
   * Sessiya yopilishi foydalanuvchi so'rovining yo'lida turadi,
   * shuning uchun yettita alohida so'rov o'rniga bitta.
   */
  private async facts(sessionId: string): Promise<SessionSignalFacts | null> {
    // Kun oynasi **sessiya boshlangan kun** bo'yicha, "hozir"
    // bo'yicha emas. Oflayn navbat (§4.6) ikki kun oldingi
    // sessiyani qayta o'ynashi mumkin: bugungi kun bo'yicha
    // baholansa, o'sha eski sessiyaga bugungi faollik uchun
    // `DAILY_CAP` qo'yilar, orqadagi kun ichidagi haqiqiy
    // suiiste'mol esa hech qachon ko'rinmasdi.
    const [when]: { started_at: Date }[] = await this.dataSource.query(
      `SELECT started_at FROM activity_sessions WHERE id = $1::uuid`,
      [sessionId],
    );
    if (!when) {
      return null;
    }

    const dayKey = toDayKey(new Date(when.started_at));
    const dayStart = dayKeyStart(dayKey);
    const dayEnd = dayKeyStart(nextDayKey(dayKey));
    const deviceWindow = new Date(Date.now() - DEVICE_WINDOW_DAYS * 24 * 60 * 60 * 1000);

    const rows: {
      session_seconds: number;
      pages_claimed: number;
      pages_fast: number;
      active_hours_today: number;
      accepted_seconds_today: number;
      accounts_on_device: number;
      device_registered: boolean;
      concurrent_sessions: number;
      session_seconds_today: number[] | null;
      day_flags: string[] | null;
    }[] = await this.dataSource.query(
      `WITH me AS (
         SELECT id, user_id, device_id, started_at,
                COALESCE(ended_at, last_heartbeat_at, started_at) AS ended_at,
                pages_claimed, pages_fast
           FROM activity_sessions
          WHERE id = $1::uuid
       )
       SELECT
         GREATEST(0, EXTRACT(EPOCH FROM (me.ended_at - me.started_at))::int) AS session_seconds,
         me.pages_claimed,
         me.pages_fast,
         (SELECT count(DISTINCT date_trunc('hour', i.from_at))::int
            FROM activity_intervals i
           WHERE i.user_id = me.user_id
             AND i.from_at >= $2::timestamptz AND i.from_at < $3::timestamptz
         ) AS active_hours_today,
         -- Kunlik chegara **kesilishidan oldingi** vaqt: kesilgan
         -- qiymat (valid_minutes) hech qachon chegaradan oshmaydi,
         -- ya'ni u bilan taqqoslash qoidani hech qachon ishlatmasdi.
         (SELECT COALESCE(SUM(d.reading_seconds + d.listening_seconds), 0)::int
            FROM daily_activity d
           WHERE d.user_id = me.user_id AND d.day_key = $4
         ) AS accepted_seconds_today,
         (SELECT count(DISTINCT o.user_id)::int
            FROM activity_sessions o
           WHERE me.device_id IS NOT NULL
             AND o.device_id = me.device_id
             AND o.started_at >= $5::timestamptz
         ) AS accounts_on_device,
         -- Ro'yxatdan o'tgan qurilma: litsenziya olgan, ya'ni
         -- kontentni haqiqatan ochgan qurilma (devices.publicKey).
         EXISTS (
           SELECT 1 FROM devices d
            WHERE d."userId" = me.user_id AND d."deviceId" = me.device_id
         ) AS device_registered,
         -- Kesishish **boshqa qurilmada**: bir qurilmada ikki kitob
         -- ochib qo'yish normal hodisa (va vaqt baribir ikki marta
         -- sanalmaydi — activity_intervals qoplamasi).
         (SELECT count(*)::int
            FROM activity_sessions o
           WHERE o.user_id = me.user_id
             AND o.id <> me.id
             AND me.device_id IS NOT NULL AND o.device_id IS NOT NULL
             AND o.device_id <> me.device_id
             -- Nol uzunlikdagi sessiya kesishgan deb hisoblanmaydi:
             -- POST /activity/sessions qator yaratadi, heartbeat
             -- esa kelmasligi mumkin (ilova darhol fonga ketdi).
             -- Bunda telefon sessiyasi ichida ochilgan va darhol
             -- tashlab ketilgan planshet sessiyasi halol
             -- foydalanuvchiga bayroq qo'yardi.
             AND COALESCE(o.ended_at, o.last_heartbeat_at) IS NOT NULL
             AND o.started_at < me.ended_at
             AND COALESCE(o.ended_at, o.last_heartbeat_at) > me.started_at
         ) AS concurrent_sessions,
         (SELECT COALESCE(
                   array_agg(
                     GREATEST(0, EXTRACT(EPOCH FROM (
                       COALESCE(o.ended_at, o.last_heartbeat_at, o.started_at) - o.started_at
                     ))::int)
                   ),
                   '{}'::int[]
                 )
            FROM activity_sessions o
           WHERE o.user_id = me.user_id
             AND o.started_at >= $2::timestamptz AND o.started_at < $3::timestamptz
         ) AS session_seconds_today,
         -- Shu kunning boshqa sessiyalarida allaqachon qo'yilgan
         -- bayroqlar: kun darajasidagi signal kuniga bir marta
         -- qo'yiladi (DAILY_SIGNALS izohiga qarang).
         (SELECT COALESCE(array_agg(DISTINCT f), '{}'::text[])
            FROM activity_sessions o
            CROSS JOIN LATERAL unnest(o.flags) AS f
           WHERE o.user_id = me.user_id
             AND o.id <> me.id
             AND o.started_at >= $2::timestamptz AND o.started_at < $3::timestamptz
         ) AS day_flags
       FROM me`,
      [sessionId, dayStart, dayEnd, dayKey, deviceWindow],
    );

    const row = rows[0];
    if (!row) {
      return null;
    }

    return {
      sessionSeconds: Number(row.session_seconds ?? 0),
      activeHoursToday: Number(row.active_hours_today ?? 0),
      acceptedSecondsToday: Number(row.accepted_seconds_today ?? 0),
      pagesClaimed: Number(row.pages_claimed ?? 0),
      pagesFast: Number(row.pages_fast ?? 0),
      accountsOnDevice: Number(row.accounts_on_device ?? 0),
      deviceRegistered: row.device_registered === true,
      concurrentDeviceSessions: Number(row.concurrent_sessions ?? 0),
      sessionSecondsToday: (row.session_seconds_today ?? []).map(Number),
      dayFlags: row.day_flags ?? [],
    };
  }
}
