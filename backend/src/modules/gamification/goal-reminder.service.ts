import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NotificationTemplateService } from '@modules/notifications/notification-template.service';
import { DayKey, toDayKey, toTashkentHhMm } from './day-key';
import { GamificationSettingsService } from './gamification-settings.service';
import { GoalRules } from './goal-settings';
import { effectiveGoalMinutes } from './goal-state';

/** Shablon kodi (`notificationTemplates.templates`). */
const TEMPLATE_CODE = 'REMINDER_GOAL';

/**
 * Bitta yurishda ko'pi bilan shuncha foydalanuvchi.
 *
 * Bu **cheklov emas, bo'lak**: so'rov allaqachon eslatma olganlarni
 * chiqarib tashlaydi, shuning uchun qolganlari keyingi daqiqada
 * davom etadi (`recentSlots` oynasi shuni ta'minlaydi). Ya'ni
 * chegara hech kimni tashlab ketmaydi, faqat bitta yurishni
 * daqiqaga sig'adigan qilib ushlab turadi.
 */
const BATCH_SIZE = 500;

/** Bir vaqtda shuncha yuborish — har biri ~6 so'rov va bitta HTTP. */
const SEND_CONCURRENCY = 10;

/**
 * Eslatma necha daqiqa kechikib ham yuborilishi mumkin.
 *
 * Davriy ish aniq daqiqada ishga tushishi **kafolatlanmagan**:
 * deploy, Redis uzilishi yoki oldingi yurishning cho'zilishi
 * `21:00` ni `21:01` ga suradi. Oyna bo'lmasa `21:00` ga qo'ygan
 * odam (ya'ni standart qiymatdagi deyarli hamma) o'sha kuni
 * eslatmasiz qolardi.
 *
 * Takror yuborishdan `maxPerDay` va shablonning `dailyLimit` i
 * saqlaydi, shuning uchun oyna xavfsiz.
 */
const SLOT_WINDOW_MINUTES = 5;

interface Candidate {
  userId: string;
  goalMinutes: number | null;
  pendingGoalMinutes: number | null;
  pendingGoalFrom: DayKey | null;
  /** Kun suratga olingan maqsad (kun yopilishi shunga qarab baholanadi). */
  goalSnapshot: number | null;
  goalMet: boolean;
  minutesToday: number;
  bookId: string | null;
  bookTitle: unknown;
  chapterIndex: number | null;
}

/**
 * Kunlik maqsad eslatmasi (§3.3, mobil feedback #30).
 *
 * Ilgari bu umuman yo'q edi: `reminderEnabled`/`reminderTime`
 * saqlanar, lekin ularni **hech kim o'qimasdi**. Mavjud
 * `REMINDER_JOB` esa boshqa narsa — v1 ning "anchadan beri
 * o'qimadingiz" skaneri (`scanIdleReading`).
 *
 * Nega har daqiqada: eslatma vaqti foydalanuvchiga xos (`HH:mm`),
 * ya'ni kunda bir marta ishlaydigan ish uni ushlay olmaydi.
 * Modulda bu naqsh bor (`IDLE_SESSION_JOB` ham `* * * * *`).
 *
 * **Yurish qayta boshlanishi mumkin (resumable).** So'rov bugun
 * allaqachon eslatma olganlarni chiqarib tashlaydi, shuning uchun
 * `BATCH_SIZE` ga sig'maganlar keyingi daqiqada davom etadi va
 * hech kim tashlab ketilmaydi. Bu muhim, chunki standart slot
 * (`21:00`) amalda **butun bazani** qamraydi: ustunlar nullable va
 * `COALESCE` sozlamadagi standartga tushadi, ya'ni sozlamaga
 * tegmagan har bir foydalanuvchi shu daqiqada mos keladi.
 *
 * Matn va havola `notificationTemplates` dagi `REMINDER_GOAL`
 * shablonida: admin matnni o'zgartirsa server kodiga tegilmaydi.
 *
 * Qoida gamifikatsiyada, yuborish bildirishnomalarda: modul yo'li
 * `GamificationModule → NotificationsModule` (teskarisi yo'q),
 * shuning uchun skaner shu yerda yashaydi.
 */
@Injectable()
export class GoalReminderService {
  private readonly logger = new Logger(GoalReminderService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly settings: GamificationSettingsService,
    private readonly templates: NotificationTemplateService,
  ) {}

  /** Shu daqiqaga (va yaqin o'tgan daqiqalarga) mo'ljallangan eslatmalar. */
  async scan(now = new Date()): Promise<{ checked: number; sent: number }> {
    const rules = await this.settings.getGoal();
    const dayKey = toDayKey(now);
    const slots = recentSlots(now, SLOT_WINDOW_MINUTES);

    const candidates = await this.candidates(rules, slots, dayKey);
    const sent = await this.sendAll(candidates, rules, dayKey);

    if (candidates.length > 0) {
      this.logger.log(
        `Maqsad eslatmasi (${slots[0]}): ${candidates.length} tekshirildi, ${sent} yuborildi` +
          (candidates.length === BATCH_SIZE ? ' — qolgani keyingi yurishda' : ''),
      );
    }
    return { checked: candidates.length, sent };
  }

  /**
   * Yuborishlar **cheklangan parallellik** bilan: har biri ~6
   * so'rov va bitta FCM chaqiruvi, ketma-ket qilinsa bitta yurish
   * daqiqadan oshib ketar va bitta ishchida turgan
   * `IDLE_SESSION_JOB` ni ham to'xtatib qo'yardi.
   */
  private async sendAll(
    candidates: readonly Candidate[],
    rules: GoalRules,
    dayKey: DayKey,
  ): Promise<number> {
    let sent = 0;
    for (let i = 0; i < candidates.length; i += SEND_CONCURRENCY) {
      const results = await Promise.all(
        candidates.slice(i, i + SEND_CONCURRENCY).map((c) => this.sendOne(c, rules, dayKey)),
      );
      sent += results.filter(Boolean).length;
    }
    return sent;
  }

  private async sendOne(candidate: Candidate, rules: GoalRules, dayKey: DayKey): Promise<boolean> {
    // Maqsad bajarilganini **kun yozuvi** aytadi (`goal_met`), qayta
    // hisoblash emas: kun o'sha suratga qarab yopiladi, va admin
    // variantlarni o'zgartirsa qayta hisoblash surat bilan ajralib
    // ketardi.
    if (rules.reminderSkipIfGoalDone && candidate.goalMet) {
      return false;
    }

    const goal = candidate.goalSnapshot ?? effectiveGoalMinutes(candidate, rules, dayKey);
    const left = Math.max(goal - candidate.minutesToday, 0);

    const result = await this.templates.send(TEMPLATE_CODE, candidate.userId, {
      left,
      goalMinutes: goal,
      minutesToday: candidate.minutesToday,
      // Kitob o'zgaruvchilari faqat bor bo'lganda: topilmagan kalit
      // matnda `{bookTitle}` bo'lib qoqilib qolardi. `bookId`
      // berilsa shablon servisi `refId` ni ham to'ldiradi, ya'ni
      // bosilganda kitob ochiladi (§3.25).
      ...(candidate.bookId ? { bookId: candidate.bookId } : {}),
      ...(candidate.bookTitle ? { bookTitle: candidate.bookTitle as string } : {}),
      // Bob raqami 0 dan boshlanadi, matnda esa 1 dan.
      ...(candidate.chapterIndex !== null ? { chapter: candidate.chapterIndex + 1 } : {}),
    });
    return result.sent;
  }

  /**
   * Shu oynada eslatma kutayotgan, hali olmagan foydalanuvchilar.
   *
   * `COALESCE` ikkala eslatma maydonida ham ishlatiladi: ustunlar
   * nullable va bo'sh qiymat `app-config.goal.reminder` standartini
   * bildiradi. Qator `ensure()` dan tashqari yo'l bilan ham
   * yaratilishi mumkin (`users.service.ts` reyting ko'rinishini
   * upsert qiladi), ya'ni `null` amalda uchraydi.
   *
   * `users` bo'yicha filtr **shart**: o'chirilgan yoki bloklangan
   * akkauntning `user_gamification` qatori ham, qurilmalari ham
   * joyida qoladi, ya'ni filtrsiz ularga har kuni push ketardi
   * (`notifications.service.ts` dagi segment so'rovi bilan bir xil
   * shart).
   *
   * `NOT EXISTS` bugungi eslatmalarni sanaydi va `maxPerDay` dan
   * oshganlarni chiqarib tashlaydi. Shu shart ikki ish qiladi:
   * `maxPerDay` sozlamasini **tirik** qiladi va yurishni qayta
   * boshlanadigan qiladi — oldingi yurish yarmida to'xtasa,
   * keyingisi qolganlaridan davom etadi.
   *
   * Kitob — eng oxirgi o'qilgani (tugatilmagan): shablon matni
   * `{bookTitle}`/`{chapter}` ni ishlatishi mumkin. Kitobi yo'q odam
   * ham eslatma oladi, shunchaki o'sha o'zgaruvchilar bo'sh qoladi.
   */
  private async candidates(
    rules: GoalRules,
    slots: readonly string[],
    dayKey: DayKey,
  ): Promise<Candidate[]> {
    const rows: Array<Record<string, unknown>> = await this.dataSource.query(
      `SELECT g.user_id                        AS "userId",
              g.goal_minutes                   AS "goalMinutes",
              g.pending_goal_minutes           AS "pendingGoalMinutes",
              g.pending_goal_from              AS "pendingGoalFrom",
              d.goal_minutes_snapshot          AS "goalSnapshot",
              COALESCE(d.goal_met, false)      AS "goalMet",
              COALESCE(d.valid_minutes, 0)     AS "minutesToday",
              p."bookId"                       AS "bookId",
              b.title                          AS "bookTitle",
              p."chapterIndex"                 AS "chapterIndex"
         FROM user_gamification g
         JOIN users u
           ON u.id = g.user_id AND u."isActive" = true AND u.deleted_at IS NULL
         LEFT JOIN daily_activity d
                ON d.user_id = g.user_id AND d.day_key = $3::varchar
         LEFT JOIN LATERAL (
                SELECT r."bookId", r."chapterIndex"
                  FROM reading_progress r
                 WHERE r."userId" = g.user_id
                   AND r."deleted_at" IS NULL
                   AND r."finishedAt" IS NULL
                   AND r.percent > 0
                 ORDER BY r."updated_at" DESC
                 LIMIT 1
              ) p ON true
         LEFT JOIN books b ON b.id = p."bookId" AND b."deleted_at" IS NULL
        WHERE COALESCE(g.reminder_enabled, $1::boolean) = true
          AND COALESCE(g.reminder_time, $2::varchar) = ANY($4::varchar[])
          AND (
                SELECT COUNT(*)
                  FROM notifications n
                 WHERE n."userId" = g.user_id
                   AND n.template_code = $5::varchar
                   AND n.created_at >= $6::timestamptz
              ) < $7::int
        ORDER BY g.user_id
        LIMIT $8::int`,
      [
        rules.reminderDefaultEnabled,
        rules.reminderDefaultTime,
        dayKey,
        slots,
        TEMPLATE_CODE,
        tashkentDayStart(new Date()),
        rules.reminderMaxPerDay,
        BATCH_SIZE,
      ],
    );

    return rows.map((row) => ({
      userId: row.userId as string,
      goalMinutes: row.goalMinutes as number | null,
      pendingGoalMinutes: row.pendingGoalMinutes as number | null,
      pendingGoalFrom: row.pendingGoalFrom as DayKey | null,
      goalSnapshot: row.goalSnapshot as number | null,
      goalMet: row.goalMet === true,
      minutesToday: Number(row.minutesToday ?? 0),
      bookId: (row.bookId as string | null) ?? null,
      bookTitle: row.bookTitle ?? null,
      chapterIndex: (row.chapterIndex as number | null) ?? null,
    }));
  }
}

/**
 * Hozirgi va undan oldingi `count − 1` daqiqaning Toshkent
 * slotlari, eng yangisi birinchi.
 */
export function recentSlots(now: Date, count: number): string[] {
  return Array.from({ length: count }, (_, i) =>
    toTashkentHhMm(new Date(now.getTime() - i * 60_000)),
  );
}

/** Toshkent kalendar kunining boshlanishi (UTC momenti). */
function tashkentDayStart(now: Date): Date {
  const tashkentDate = new Date(now.getTime() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return new Date(Date.parse(`${tashkentDate}T00:00:00.000Z`) - 5 * 60 * 60 * 1000);
}
