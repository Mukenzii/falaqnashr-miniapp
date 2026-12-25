import { Injectable, Logger } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { DailyActivity } from './daily-activity.entity';
import { DayKey } from './day-key';

export interface ApplyTimeInput {
  userId: string;
  dayKey: DayKey;
  format: BookFormat;
  /** Qabul qilingan soniyalar (anti-cheat filtridan o'tgan). */
  seconds: number;
  /** Hisobga olingan sahifalar (faqat oraliq boshlangan kunga). */
  pages: number;
  /** Shu kun uchun amal qiladigan maqsad. */
  goalMinutes: number;
  /** Kunlik vaqt chegarasi (`antiCheat.maxDailyMinutes`). */
  maxDailyMinutes: number;
}

export interface ApplyTimeResult {
  /** Yozishdan oldingi va keyingi to'liq daqiqalar — yong'oq shundan. */
  minutesBefore: number;
  minutesAfter: number;
  /** Kun uchun suratga olingan maqsad. */
  goalMinutes: number;
  /** Maqsad **shu yozuvda** birinchi marta bajarildimi. */
  goalJustMet: boolean;
  row: DailyActivity;
}

/**
 * Kunlik faollik yig'indisi (`daily_activity`).
 *
 * O'qib-keyin-yozish ataylab: chaqiruvchi (`ActivitySessionService`)
 * foydalanuvchi bo'yicha `pg_advisory_xact_lock` ni allaqachon olgan,
 * ya'ni poyga yo'q. Buning o'rniga aniq daqiqa o'sishi bilinadi —
 * `ACTIVE_MINUTE` yong'og'i uchun "nechta yangi daqiqa" kerak,
 * bitta SQL `UPSERT` esa buni aytib bera olmaydi.
 */
@Injectable()
export class DailyActivityService {
  private readonly logger = new Logger(DailyActivityService.name);

  async applyTime(em: EntityManager, input: ApplyTimeInput): Promise<ApplyTimeResult> {
    const existing = await em.findOne(DailyActivity, {
      where: { userId: input.userId, dayKey: input.dayKey },
    });

    const isAudio = input.format === BookFormat.AUDIO;
    const readingSeconds = (existing?.readingSeconds ?? 0) + (isAudio ? 0 : input.seconds);
    const listeningSeconds = (existing?.listeningSeconds ?? 0) + (isAudio ? input.seconds : 0);

    // Kunlik chegara (§4.4): 16 soatdan ortig'i hisoblanmaydi.
    const capSeconds = input.maxDailyMinutes * 60;
    const minutesBefore = existing?.validMinutes ?? 0;
    const minutesAfter = Math.floor(Math.min(readingSeconds + listeningSeconds, capSeconds) / 60);

    // Maqsad kun boshida suratga olinadi va kun ichida o'zgarmaydi:
    // foydalanuvchi maqsadni ko'tarsa, bugun allaqachon bajarilgan
    // kun qayta "bajarilmagan" bo'lib qolmasligi kerak (§3.3).
    const goalMinutes = existing?.goalMinutesSnapshot ?? input.goalMinutes;
    const goalMet = goalMinutes > 0 && minutesAfter >= goalMinutes;

    // Surati yo'q, lekin **daqiqasi bor** kun — bu yozuv qoidalar
    // dvigatelidan oldin yaratilgan (yoki qo'lda to'ldirilgan).
    // Unda maqsad qachon bajarilgani ma'lum emas, shuning uchun
    // "birinchi marta" deb hisoblanmaydi: aks holda dvigatel
    // ishga tushgan zahoti o'sha vaqt uchun yong'oq, seriya va
    // bayram qaytadan berilardi.
    //
    // Daqiqasi yo'q qator esa boshqa narsa: uni `markFrozen`
    // muzlatgich belgisi uchun yaratgan va unda surat ataylab
    // yo'q. Uni ham "eski yozuv" deb hisoblash muzlatilgan kunni
    // abadiy yopib qo'yardi — kechikkan oflayn ma'lumot (§4.6)
    // o'sha kunni hech qachon bajarilgan qila olmasdi.
    const snapshotMissing =
      existing !== null && existing.goalMinutesSnapshot === null && minutesBefore > 0;
    if (snapshotMissing && goalMet) {
      this.logger.warn(
        `Surati yo'q kun maqsadga yetgan (${input.userId}, ${input.dayKey}) — qayta berilmadi.`,
      );
    }
    const goalJustMet = goalMet && !(existing?.goalMet ?? false) && !snapshotMissing;

    const row: Partial<DailyActivity> = {
      userId: input.userId,
      dayKey: input.dayKey,
      readingSeconds,
      listeningSeconds,
      validMinutes: minutesAfter,
      pages: (existing?.pages ?? 0) + input.pages,
      goalMinutesSnapshot: goalMinutes,
      goalMet,
      firstGoalAt: existing?.firstGoalAt ?? (goalJustMet ? new Date() : null),
    };

    await em
      .createQueryBuilder()
      .insert()
      .into(DailyActivity)
      .values(row)
      .orUpdate(
        [
          'reading_seconds',
          'listening_seconds',
          'valid_minutes',
          'pages',
          'goal_minutes_snapshot',
          'goal_met',
          'first_goal_at',
        ],
        ['user_id', 'day_key'],
      )
      .execute();

    return {
      minutesBefore,
      minutesAfter,
      goalMinutes,
      goalJustMet,
      row: row as DailyActivity,
    };
  }

  /**
   * Kun yopish uchun kerakli kunlar (`from` dan `to` ga, ikkisi ham
   * kiradi), kun kaliti bo'yicha tartiblangan.
   *
   * Faollik bo'lmagan kun jadvalda yo'q — chaqiruvchi ularni
   * "o'tkazib yuborilgan" deb to'ldiradi.
   */
  async findRange(
    em: EntityManager,
    userId: string,
    from: DayKey,
    to: DayKey,
  ): Promise<DailyActivity[]> {
    return em
      .createQueryBuilder(DailyActivity, 'd')
      .where('d.user_id = :userId', { userId })
      .andWhere('d.day_key >= :from', { from })
      .andWhere('d.day_key <= :to', { to })
      .orderBy('d.day_key', 'ASC')
      .getMany();
  }

  /**
   * Muzlatgich bilan qoplangan kunlarni belgilaydi (§3.4/3).
   *
   * Qator **yaratilishi** mumkin: muzlatilgan kunda faollik
   * bo'lmagan, ya'ni `daily_activity` da qatori ham yo'q. Ko'rinish
   * tomoni (kalendar, hafta nuqtalari, seriya tarixi) o'sha kunni
   * shu ustun bo'yicha ajratadi — belgilanmasa seriya saqlanib
   * qolgani holda kun `MISSED` bo'lib ko'rinardi va kalendarda
   * `FREEZE` holati hech qachon chiqmasdi.
   *
   * `goal_minutes_snapshot` yozilmaydi: kun bajarilmagan, surat esa
   * "o'sha kuni amal qilgan maqsad" ma'nosini saqlab qolishi kerak.
   */
  async markFrozen(em: EntityManager, userId: string, dayKeys: readonly DayKey[]): Promise<void> {
    if (!dayKeys.length) {
      return;
    }
    await em.query(
      `INSERT INTO daily_activity (user_id, day_key, frozen)
       SELECT $1::uuid, key, true FROM unnest($2::varchar[]) AS key
       ON CONFLICT (user_id, day_key) DO UPDATE SET frozen = true`,
      [userId, dayKeys],
    );
  }

  /**
   * Muzlatgich belgisini olib tashlaydi (§4.6).
   *
   * Kechikkan oflayn ma'lumot kunni o'z kuchi bilan bajarilgan
   * qilsa, muzlatgich qaytariladi — ya'ni kun endi muzlatilgan
   * emas. Belgi qolib ketsa, kalendarda o'sha kun "muzlatilgan"
   * bo'lib turardi, zaxira esa allaqachon qaytarilgan bo'lardi.
   */
  async clearFrozen(em: EntityManager, userId: string, dayKeys: readonly DayKey[]): Promise<void> {
    if (!dayKeys.length) {
      return;
    }
    await em.query(
      `UPDATE daily_activity SET frozen = false
        WHERE user_id = $1::uuid AND day_key = ANY($2::varchar[]) AND frozen = true`,
      [userId, dayKeys],
    );
  }
}
