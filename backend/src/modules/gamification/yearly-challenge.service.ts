import { Injectable } from '@nestjs/common';
import { ActivityHistoryService } from './activity-history.service';
import { GamificationSettingsService } from './gamification-settings.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '@modules/users/entities/user.entity';
import { toDayKey } from './day-key';
import {
  YearlyChallengeView,
  effectiveYear,
  targetForYear,
  yearlyProgress,
} from './yearly-challenge';

/**
 * `GET /me/challenges/yearly` — yillik marafon (§3.9).
 *
 * Maqsad **hammaga bir xil** (Q10), faqat admin o'zgartiradi —
 * shuning uchun `PUT` yo'q va `isCustomTarget` doim `false`.
 */
@Injectable()
export class YearlyChallengeService {
  constructor(
    private readonly settings: GamificationSettingsService,
    private readonly history: ActivityHistoryService,
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  async view(userId: string, requestedYear?: number): Promise<YearlyChallengeView> {
    const rules = await this.settings.getYearlyChallenge();
    const year = requestedYear ?? effectiveYear(rules);

    const range = { from: `${year}-01-01`, to: `${year}-12-31` } as const;

    // Tugatilgan kitoblar **yong'oq ledgeridan**: u faqat foiz
    // va vaqt ulushi shartidan o'tgandan keyin yoziladi.
    // `reading_progress` dan sanalsa, marafonni bir nechta
    // HTTP so'rov bilan yakunlab, `MARATHONER` nishonini
    // olish mumkin bo'lardi.
    const verified = await this.history.booksFinished(userId, range);

    // Eski ilovada (v1) ledger yo'q edi — launchgacha tugatilgan
    // kitoblar `reading_progress` dan qo'shiladi (A2 qarori,
    // 2026-11-05). `startDate` belgilanmagan bo'lsa qo'shilmaydi:
    // chegara yo'q paytda forjlangan va haqiqiy yozuvni ajratib
    // bo'lmaydi.
    const legacy = rules.startDate
      ? await this.history.booksFinishedBeforeLaunch(userId, range, rules.startDate)
      : 0;

    // Oyna boshi — launch yoki ro'yxatdan o'tish kuni (qaysi biri
    // keyin bo'lsa). Shundan oldin "ortda" degan tushuncha yo'q.
    //
    // `startDate` yo'q bo'lsa oyna **bugundan** boshlanadi, ya'ni
    // hech kim ortda emas. Ilgari bu yerda ro'yxatdan o'tish kuni
    // qolardi — prodda 12 000+ foydalanuvchining ro'yxat kuni
    // o'tgan yillarda, demak oyna 1-yanvarga tushib, hamma
    // "3 kitob ortda" ni ko'rardi. Operator launch kunini
    // yozmaguncha xavfsiz tomon tanlanadi.
    const windowStart = rules.startDate
      ? laterDay(rules.startDate, await this.registeredDay(userId))
      : toDayKey(new Date());

    return yearlyProgress(
      year,
      targetForYear(rules, year),
      verified + legacy,
      new Date(),
      windowStart,
    );
  }

  /** Foydalanuvchi ro'yxatdan o'tgan kun (`YYYY-MM-DD`). */
  private async registeredDay(userId: string): Promise<string | null> {
    const [row] = await this.users.query(
      // Toshkent kuni (03:00 chegarasi) — ledger `day_key` bilan
      // bir xil, aks holda kech kirgan foydalanuvchining oynasi
      // bir kun oldin boshlanardi.
      `SELECT to_char(((created_at AT TIME ZONE 'UTC') + interval '2 hours')::date, 'YYYY-MM-DD')
                AS day
         FROM users WHERE id = $1::uuid`,
      [userId],
    );
    return (row?.day as string | undefined) ?? null;
  }
}

/** Ikki kundan **keyingisi** (`null` — e'tiborsiz). */
function laterDay(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}
