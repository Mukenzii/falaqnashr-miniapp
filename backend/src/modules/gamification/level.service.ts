import { Injectable, Logger } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { Celebration } from './celebration.entity';
import { CelebrationType } from './celebration.enum';
import { CelebrationView, CelebrationsService, toCelebrationView } from './celebrations.service';
import { GamificationSettingsService } from './gamification-settings.service';
import { GamificationStateService } from './gamification-state.service';
import { earnedLevel, grantedLevel, levelProgress } from './level-rules';
import { UserGamification } from './user-gamification.entity';

/**
 * Daraja mexanikasi (BACKEND_API.md §3.6).
 *
 * Qoidalar dvigatelidan alohida, chunki uni **ikki tomon**
 * ishlatadi: heartbeat (daraja oshishi) va anti-cheat bekor
 * qilishi (daraja pasayishi). Ledger servisi dvigatelga bog'lansa
 * aylanma bog'liqlik hosil bo'lardi — dvigatel allaqachon
 * ledgerga tayanadi.
 */
@Injectable()
export class LevelService {
  private readonly logger = new Logger(LevelService.name);

  constructor(
    private readonly settings: GamificationSettingsService,
    private readonly state: GamificationStateService,
    private readonly celebrations: CelebrationsService,
  ) {}

  /**
   * Daraja oshganini tekshiradi va `LEVEL_UP` bayramini chiqaradi (§3.6).
   *
   * Yong'oq bir nechta manbadan kelgani uchun (daqiqa, maqsad,
   * seriya, bob, kitob) tekshiruv har berishdan keyin emas,
   * heartbeat tranzaksiyasining **oxirida bir marta** chaqiriladi:
   * aks holda bitta heartbeat'da bir necha marta hisoblanar, bir
   * xil natijada esa idempotentlik kaliti baribir bittasini
   * qoldirardi — ya'ni faqat behuda so'rov.
   *
   * Qator qulflanadi: daraja va bayram birga yoziladi, ikki
   * parallel heartbeat ikkita bir xil bayram yasamasligi kerak
   * (kalit ham ushlab qoladi, lekin qulf qatorni ham himoya
   * qiladi).
   */
  async checkLevelUp(em: EntityManager, userId: string): Promise<CelebrationView[]> {
    const { levels, levelsBroken } = await this.settings.getAll();
    if (levelsBroken) {
      // Narvon standart zaxira — haqiqiy admin sozlamasi emas.
      // Shu paytda daraja berilsa, admin qattiqroq narvon yozgan
      // holatda kesib o'tilmagan daraja **abadiy** berilib
      // qolardi: pol pasaymaydi. Sozlama tuzalguncha daraja
      // o'sishi to'xtaydi — keyingi heartbeat'da tiklanadi.
      this.logger.warn("`levels` sozlamasi ishonchsiz — daraja tekshiruvi o'tkazib yuborildi.");
      return [];
    }

    const state = await this.state.lock(em, userId);
    const { crossed, granted } = levelProgress(state.levelCode, state.acornsTotal, levels);
    if (granted === null) {
      return [];
    }

    const emitted: CelebrationView[] = [];
    let previous = grantedLevel(levels, state.levelCode);

    for (const level of crossed) {
      const next = levels.find((item) => item.minAcorns > level.minAcorns) ?? null;
      await this.emit(em, emitted, {
        userId,
        type: CelebrationType.LEVEL_UP,
        // Kalit kod bo'yicha: raqam narvon tahririda siljiydi.
        idempotencyKey: `LEVEL:${userId}:${level.code}`,
        payload: {
          level: { number: level.number, name: level.name },
          previousLevel: previous && { number: previous.number, name: previous.name },
          acornsTotal: state.acornsTotal,
          // `giftId` yo'q: `GIFT_BOX` ochilishi inventarga qator
          // yozishni talab qiladi, u sovg'alar bandida qo'shiladi.
          unlocks: level.unlocks.map((unlock) => ({ type: unlock.type, title: unlock.title })),
          nextLevel: next && { name: next.name, minAcorns: next.minAcorns },
        },
      });
      previous = level;
    }

    await em.update(UserGamification, { userId }, { levelCode: granted.code });
    return emitted;
  }

  /**
   * Bekor qilingan yong'oqdan keyin darajani qayta hisoblaydi.
   *
   * Daraja o'z-o'zidan pasaymaydi (§3.6) — lekin bu qoida
   * **adminning tuzatishi** haqida, anti-cheat jazosi haqida
   * emas. `SESSION_REVERSAL` firibgarlik sessiyasini qaytaradi:
   * yong'oq yechiladi, daraja esa qolsa, firibgar yo'qotgan
   * balansi bilan birga ololmagan avatar, ramka va sovg'a
   * qutisini ushlab qolardi — ya'ni jazo faqat yarmi ishlardi.
   *
   * Endi berilmagan pog'onalarning bayramlari ham o'chiriladi:
   * `LEVEL:{user}:{kod}` kaliti qolsa, foydalanuvchi o'sha
   * darajaga halol yetib kelganda bayram ko'rsatilmasdi.
   */
  async recomputeLevel(em: EntityManager, userId: string): Promise<void> {
    const { levels, levelsBroken } = await this.settings.getAll();
    if (levelsBroken) {
      return;
    }

    const state = await this.state.lock(em, userId);
    const granted = grantedLevel(levels, state.levelCode);
    const reached = earnedLevel(state.acornsTotal, levels);

    // Faqat pasaytirish: ko'tarilish `checkLevelUp` ning ishi
    // (u bayram ham chiqaradi).
    if (!granted || !reached || reached.minAcorns >= granted.minAcorns) {
      return;
    }

    const revoked = levels
      .filter((level) => level.minAcorns > reached.minAcorns)
      .map((level) => `LEVEL:${userId}:${level.code}`);
    await em.delete(Celebration, { userId, idempotencyKey: In(revoked) });
    await em.update(UserGamification, { userId }, { levelCode: reached.code });
    this.logger.log(`Daraja qayta hisoblandi: ${userId} → ${reached.code}`);
  }

  private async emit(
    em: EntityManager,
    collected: CelebrationView[],
    input: Parameters<CelebrationsService['emit']>[1],
  ): Promise<void> {
    const created = await this.celebrations.emit(em, input);
    if (created) {
      collected.push(toCelebrationView(created));
    }
  }
}
