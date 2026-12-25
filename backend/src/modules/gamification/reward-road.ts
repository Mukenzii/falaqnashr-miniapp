import { RoadStep, StreakReward } from './reward-rules';

/** Yo'l qadamining holati (§3.11). */
export type RoadStatus = 'LOCKED' | 'NEXT' | 'READY' | 'CLAIMED' | 'EXPIRED';

export interface RoadStepView {
  rewardId: string;
  atAcorns: number;
  title: unknown;
  subtitle: unknown;
  status: RoadStatus;
  /** Faqat `NEXT` da — `0..1`. */
  progress?: number;
}

/**
 * Yo'l qadamining barqaror identifikatori.
 *
 * Chegara bo'yicha, sovg'a kodi bo'yicha emas: admin bir xil
 * sovg'ani ikki chegaraga qo'yishi mumkin (`GIFT_BOX_ROAD` kabi
 * qutilar tabiiy ravishda qayta ishlatiladi). Kod bo'yicha
 * belgilansa, birinchisi berilgach ikkinchisi ham "Olindi" bo'lib
 * ko'rinar va hech qachon berilmasdi. Shartnomadagi namunaviy
 * `rewardId` lar ham chegaradan olingan (`r-300`, `r-1500`).
 */
export function roadStepId(step: RoadStep): string {
  return `road-${step.atAcorns}`;
}

/**
 * Yo'lni holatlar bilan belgilaydi (§3.11).
 *
 * `CLAIMED` — chegara kesib o'tilgan va sovg'a berilgan.
 * `NEXT` — yetib kelinmagan **birinchi** qadam (ilovada
 * "KEYINGI SOVG'A" sarlavhasi), qolganlari `LOCKED`.
 *
 * Chegaradan o'tgan, lekin hali berilmagan qadam `READY` bo'lib
 * turadi: berish heartbeat'da bo'ladi, o'qish so'rovi esa hech
 * narsa bermaydi.
 *
 * `grantable` — sovg'a umuman beriladimi (katalogda faolmi).
 * Berilmaydigan qadam ro'yxatda **qoladi** (shartnoma shuni
 * talab qiladi: "KEYINGI SOVG'A" kartasi chiqishi kerak), lekin
 * chegaradan o'tgach `READY` emas, `LOCKED` bo'ladi — aks holda
 * foydalanuvchi hech qachon kelmaydigan sovg'ani abadiy kutib
 * turardi.
 */
export function roadView(
  road: readonly RoadStep[],
  acornsTotal: number,
  granted: ReadonlySet<string>,
  grantable: (rewardCode: string) => boolean = () => true,
): RoadStepView[] {
  let nextMarked = false;

  return road.map((step) => {
    const reached = acornsTotal >= step.atAcorns;
    let status: RoadStatus;

    if (granted.has(roadStepId(step))) {
      status = 'CLAIMED';
    } else if (reached && grantable(step.rewardCode)) {
      // Chegara o'tilgan, lekin hali berilmagan (heartbeat kutilmoqda).
      status = 'READY';
    } else if (reached) {
      // Chegara o'tilgan, lekin sovg'a berilmaydi (arxivlangan
      // yoki hozircha o'chirilgan — `PROMO_CODE` kabi). `READY`
      // deb ko'rsatilsa, foydalanuvchi hech qachon kelmaydigan
      // sovg'ani abadiy kutib turardi.
      status = 'LOCKED';
    } else if (!nextMarked) {
      status = 'NEXT';
      nextMarked = true;
    } else {
      status = 'LOCKED';
    }

    const view: RoadStepView = {
      rewardId: roadStepId(step),
      atAcorns: step.atAcorns,
      title: step.title,
      subtitle: step.subtitle,
      status,
    };
    if (status === 'NEXT') {
      view.progress = share(acornsTotal, step.atAcorns);
    }
    return view;
  });
}

/** "KEYINGI SOVG'A" kartasi; hammasi olingan bo'lsa `null`. */
export interface NextReward {
  rewardId: string;
  title: unknown;
  atAcorns: number;
  remaining: number;
  progress: number;
}

export function nextReward(road: readonly RoadStep[], acornsTotal: number): NextReward | null {
  const step = road.find((item) => acornsTotal < item.atAcorns);
  if (!step) {
    return null;
  }
  return {
    rewardId: roadStepId(step),
    title: step.title,
    atAcorns: step.atAcorns,
    remaining: step.atAcorns - acornsTotal,
    progress: share(acornsTotal, step.atAcorns),
  };
}

export interface StreakRewardView {
  rewardId: string;
  streakDays: number;
  title: unknown;
  status: RoadStatus;
  current: number;
}

/**
 * Seriya sovg'alari (§3.11).
 *
 * Chegara **joriy** seriya bo'yicha, eng uzuni bo'yicha emas:
 * sovg'a `streak.current` chegaraga yetganda beriladi, shuning
 * uchun ko'rinish ham shunga tayanishi kerak. `best` ishlatilsa,
 * 30 kunga yetib keyin uzgan odamga "Tayyor!" ko'rsatilar, berish
 * mantiqi esa uni hech qachon bermasdi — bir marta olingan
 * sovg'a esa `granted` orqali abadiy `CLAIMED` bo'lib qoladi.
 *
 * `repeatable` sovg'a uchun olinganlik **joriy tsikl** bo'yicha
 * tekshiriladi: 7 kunlik quti har 7 kunda qayta beriladi (Q8),
 * ya'ni 1-tsikl olingani 2-tsiklni "Olindi" qilib qo'ymasligi
 * kerak.
 *
 * `grantable` — sovg'a (yoki uning qutisi) haqiqatan
 * beriladimi; yo'l qadamidagi bilan bir xil qoida.
 */
export function streakView(
  rewards: readonly StreakReward[],
  current: number,
  granted: ReadonlySet<string>,
  grantable: (reward: StreakReward) => boolean = () => true,
): StreakRewardView[] {
  return rewards.map((reward) => {
    const id = streakRewardId(reward, cycleOf(reward, current));
    let status: RoadStatus;
    if (granted.has(id)) {
      status = 'CLAIMED';
    } else if (current >= reward.streakDays && grantable(reward)) {
      status = 'READY';
    } else {
      // Yo'l qadamidagi kabi: berilmaydigan sovg'a `READY` deb
      // ko'rsatilsa, foydalanuvchi hech qachon kelmaydiganini
      // abadiy kutib turardi.
      status = 'LOCKED';
    }
    return {
      rewardId: streakRewardId(reward),
      streakDays: reward.streakDays,
      title: reward.title,
      status,
      current,
    };
  });
}

/**
 * Joriy tsikl raqami: `repeatable` sovg'a uchun seriya necha
 * marta chegarani kesib o'tgani (7, 14, 21 → 1, 2, 3).
 *
 * Takrorlanmaydigan sovg'ada har doim 1.
 */
export function cycleOf(reward: StreakReward, current: number): number {
  if (!reward.repeatable || reward.streakDays < 1) {
    return 1;
  }
  return Math.max(1, Math.floor(current / reward.streakDays));
}

/**
 * Seriya sovg'asining identifikatori.
 *
 * `cycle` berilsa — olinganlikni tekshirish uchun ichki kalit;
 * berilmasa — ilovaga ko'rinadigan barqaror id.
 */
export function streakRewardId(reward: StreakReward, cycle?: number): string {
  return cycle === undefined
    ? `streak-${reward.streakDays}`
    : `streak-${reward.streakDays}-${cycle}`;
}

/** `0..1`, ikki kasr xonasi. */
function share(value: number, of: number): number {
  if (of <= 0) return 1;
  return Math.round(Math.min(1, Math.max(0, value) / of) * 100) / 100;
}
