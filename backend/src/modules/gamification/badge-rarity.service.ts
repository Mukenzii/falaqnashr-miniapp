import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserBadge } from './user-badge.entity';

/**
 * Nishonlarning kamyobligi: `rarityPercent` (§3.7).
 *
 * "O'quvchilarning atigi 12% ida bor" — maxraj **faol**
 * foydalanuvchilar, ya'ni gamifikatsiya qatori bor va hech
 * bo'lmasa bir marta faollik ko'rsatganlar. Ro'yxatdan o'tib
 * hech narsa o'qimaganlar kiritilsa, har nishon sun'iy ravishda
 * kamyob ko'rinardi.
 */
@Injectable()
export class BadgeRarityService {
  private readonly logger = new Logger(BadgeRarityService.name);

  constructor(
    @InjectRepository(UserBadge)
    private readonly badges: Repository<UserBadge>,
  ) {}

  /** Kunlik cron. Yangi natija eskisining ustiga yoziladi. */
  async recompute(): Promise<number> {
    const [{ total }] = await this.badges.query(
      `SELECT COUNT(DISTINCT user_id)::int AS total FROM daily_activity`,
    );
    const active = Number(total ?? 0);
    if (active === 0) {
      // Hali faol foydalanuvchi yo'q: nolga bo'lish o'rniga
      // eski qiymatlar qoldiriladi.
      return 0;
    }

    // Surat ham, maxraj ham **bir xil populyatsiyadan**: faol
    // bo'lmagan foydalanuvchiga qo'lda berilgan nishon (`MANUAL`,
    // `PRIZE`) suratga tushsa, nisbat 100% dan oshib ketar va
    // `LEAST` uni jimgina yashirardi.
    const result = await this.badges.query(
      `INSERT INTO badge_rarity (code, percent, computed_at)
       SELECT b.code,
              LEAST(100, ROUND(COUNT(DISTINCT b.user_id) * 100.0 / $1::int))::smallint,
              now()
         FROM user_badges b
        WHERE EXISTS (SELECT 1 FROM daily_activity d WHERE d.user_id = b.user_id)
        GROUP BY b.code
       ON CONFLICT (code) DO UPDATE
          SET percent = EXCLUDED.percent, computed_at = EXCLUDED.computed_at
       RETURNING code`,
      [active],
    );

    // Egasi qolmagan nishonning eski foizi abadiy osilib
    // qolmasin (`INSERT … SELECT` hech qachon o'chirmaydi).
    const codes = result.map((row: { code: string }) => row.code);
    await this.badges.query(`DELETE FROM badge_rarity WHERE NOT (code = ANY($1::varchar[]))`, [
      codes,
    ]);

    this.logger.log(
      `Kamyoblik yangilandi: ${result.length} ta nishon, ${active} faol foydalanuvchi.`,
    );
    return result.length;
  }

  /** Kod bo'yicha foizlar; yozuvi yo'q nishon xaritaga tushmaydi. */
  async percents(): Promise<Map<string, number>> {
    const rows = await this.badges.query(`SELECT code, percent FROM badge_rarity`);
    return new Map(rows.map((row: any) => [row.code as string, Number(row.percent)]));
  }
}
