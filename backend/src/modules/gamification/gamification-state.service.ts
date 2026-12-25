import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { DayKey, toDayKey } from './day-key';
import { UpdateGoalDto } from './dto/goal.dto';
import { GoalRules } from './goal-settings';
import { GoalSettingsView, applyGoalChange, effectiveGoalMinutes } from './goal-state';
import { GamificationSettingsService } from './gamification-settings.service';
import { DailyActivity } from './daily-activity.entity';
import { UserGamification } from './user-gamification.entity';

/**
 * Foydalanuvchining gamifikatsiya holati: maqsad, eslatma, seriya.
 *
 * Qator talab bo'yicha yaratiladi (`ensure`), ro'yxatdan o'tishda
 * emas: 6500 ta mavjud foydalanuvchiga migratsiya bilan qator
 * qo'shish ham, har signup'ga qo'shimcha yozuv ham kerak emas —
 * holat faqat gamifikatsiya ishlatilganda paydo bo'ladi.
 */
@Injectable()
export class GamificationStateService {
  private readonly logger = new Logger(GamificationStateService.name);

  constructor(
    private readonly settings: GamificationSettingsService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Holat qatorini qaytaradi, kerak bo'lsa yaratadi.
   *
   * Eslatma sozlamalari qator yaratilganda **yoziladi**: ularning
   * yagona manbai shu qator (§3.3), eslatma skaneri esa
   * `reminder_enabled = true` indeksi bo'yicha ishlaydi. `null`
   * qoldirilsa, API "eslatma yoqilgan, 21:00" deb ko'rsatar, skaner
   * esa bu odamni hech qachon tanlamasdi — ya'ni standart bo'yicha
   * yoqilgan foydalanuvchilarning hech biri eslatma olmasdi.
   *
   * `ON CONFLICT DO NOTHING` — parallel ikki so'rov bir vaqtda
   * kelsa ikkinchisi yiqilmasin.
   */
  async ensure(userId: string, manager?: EntityManager): Promise<UserGamification> {
    const em = manager ?? this.dataSource.manager;
    const rules = await this.settings.getGoal();
    await em.query(
      `INSERT INTO user_gamification (user_id, acorns_total, reminder_enabled, reminder_time)
       VALUES ($1::uuid, 0, $2::boolean, $3::varchar)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId, rules.reminderDefaultEnabled, rules.reminderDefaultTime],
    );
    return em.findOneOrFail(UserGamification, { where: { userId } });
  }

  /** Maqsad va eslatma sozlamalari (§3.3 javobi shaklida). */
  async view(userId: string): Promise<GoalSettingsView> {
    const state = await this.ensure(userId);
    const rules = await this.settings.getGoal();
    return this.goalView(state, rules, toDayKey(new Date()));
  }

  /**
   * Maqsad va eslatmani yangilaydi (§3.3).
   *
   * `minutes` sozlamadagi variantlardan biri bo'lishi shart: ilova
   * kartochkalarni `app-config.goal.options` dan chizadi, ya'ni
   * boshqa qiymat faqat qo'lda yasalgan so'rovdan kelishi mumkin.
   */
  async setGoal(userId: string, dto: UpdateGoalDto): Promise<GoalSettingsView> {
    const rules = await this.settings.getGoal();
    if (rules.optionsBroken) {
      // Standart ro'yxatga qaytib qabul qilish — admin olib
      // tashlagan past maqsadni ruxsat etish degani bo'lardi.
      this.logger.error("`dailyGoal.options` sozlamasi yaroqsiz — maqsad o'zgartirilmadi.");
      throw new ServiceUnavailableException('gamification.goal_not_configured');
    }
    if (!rules.options.includes(dto.minutes)) {
      throw new BadRequestException('gamification.invalid_goal_minutes');
    }

    const today = toDayKey(new Date());
    return this.dataSource.transaction(async (em) => {
      const state = await this.lock(em, userId);
      // Bugungi natijani arzonlashtirishdan himoya faqat bugun
      // haqiqatan faollik bo'lsa kerak (`goal-state.ts` izohi).
      const goal = applyGoalChange(
        state,
        dto.minutes,
        rules,
        today,
        await this.hasCountedToday(em, userId, today),
      );

      // Eslatma maydonlari ixtiyoriy: berilmaganini **yozmaymiz**,
      // aks holda faqat maqsadni o'zgartirgan so'rov eslatmani
      // `null` qilib tashlardi (mobil feedback #18).
      const reminder = {
        ...(dto.reminderEnabled !== undefined ? { reminderEnabled: dto.reminderEnabled } : {}),
        ...(dto.reminderTime !== undefined ? { reminderTime: dto.reminderTime } : {}),
      };

      await em.update(UserGamification, { userId }, { ...goal, ...reminder });

      // `today` qayta hisoblanmaydi: 03:00 chegarasi ikki chaqiruv
      // orasiga tushsa, javob "o'zgarish bugun kuchga kirdi" deb
      // ko'rsatar, qator esa ertaga yozilgan bo'lardi.
      return this.goalView(
        {
          ...state,
          ...goal,
          ...reminder,
        },
        rules,
        today,
      );
    });
  }

  /**
   * Bugungi kun **maqsadga bog'lanib qolganmi**.
   *
   * O'lchov `goalMinutesSnapshot` — `validMinutes` emas.
   * `DailyActivityService.applyTime` suratni kunning **birinchi**
   * faolligida muzlatadi va `goalMet` ni shundan keyin har doim
   * o'sha suratga qarab hisoblaydi.
   *
   * `validMinutes` bo'yicha tekshirish ikkisini ajratib qo'yardi:
   * 40 soniya o'qilgan kunda qator bor, surat muzlatilgan, lekin
   * `validMinutes` hali `0`. Unda yangi maqsad "bugundan" deb
   * ko'rsatilar, kun esa eski surat bo'yicha baholanishda davom
   * etardi — foydalanuvchi 5 daqiqa o'qib, ilovada "bajarildi"
   * ni ko'rar, yong'oq ham, seriya kuni ham olmasdi.
   */
  private async hasCountedToday(
    em: EntityManager,
    userId: string,
    today: DayKey,
  ): Promise<boolean> {
    const row = await em.findOne(DailyActivity, {
      where: { userId, dayKey: today },
      // `as never` **ataylab yo'q**: nom o'zgarsa yoki maydon
      // olib tashlansa, kompilyator shu yerda to'xtashi kerak.
      // Aks holda yuklangan qator uchun qiymat `undefined` bo'lar,
      // tekshiruv har doim `false` qaytarar va kechiktirish
      // himoyasi **jimgina o'chib qolardi**.
      select: { userId: true, dayKey: true, goalMinutesSnapshot: true },
    });
    return row?.goalMinutesSnapshot != null;
  }

  /**
   * Holat qatorini qulflab o'qiydi.
   *
   * Maqsad o'zgarishi va kun yopilishi bir xil qatorni yozadi;
   * qulfsiz holda ikkisi bir-birining natijasini yo'qotardi.
   */
  async lock(em: EntityManager, userId: string): Promise<UserGamification> {
    await this.ensure(userId, em);
    return em.findOneOrFail(UserGamification, {
      where: { userId },
      lock: { mode: 'pessimistic_write' },
    });
  }

  /**
   * Maqsad sozlamalarini javob shakliga o'giradi (§3.3).
   *
   * Ommaviy: `GET /me/gamification` holat qatorini allaqachon
   * o'qigan bo'ladi va `view()` ni qayta chaqirish qatorni ikkinchi
   * marta o'qishga olib kelardi.
   */
  goalView(state: UserGamification, rules: GoalRules, today: DayKey): GoalSettingsView {
    return {
      minutes: effectiveGoalMinutes(state, rules, today),
      // Kuni kelgan o'zgarish `minutes` ichida ko'rinadi, shuning
      // uchun `pending` sifatida qayta ko'rsatilmaydi.
      pendingMinutes:
        state.pendingGoalFrom !== null && state.pendingGoalFrom > today
          ? state.pendingGoalMinutes
          : null,
      pendingFrom:
        state.pendingGoalFrom !== null && state.pendingGoalFrom > today
          ? state.pendingGoalFrom
          : null,
      reminderEnabled: state.reminderEnabled ?? rules.reminderDefaultEnabled,
      reminderTime: state.reminderTime ?? rules.reminderDefaultTime,
    };
  }
}
