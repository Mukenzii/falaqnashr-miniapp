import { RoadStep, StreakReward } from './reward-rules';
import {
  cycleOf,
  nextReward,
  roadStepId,
  roadView,
  streakRewardId,
  streakView,
} from './reward-road';

const road: RoadStep[] = [
  { atAcorns: 300, rewardCode: 'A', title: { uz: 'A' }, subtitle: null, sortOrder: 1 },
  { atAcorns: 1000, rewardCode: 'B', title: { uz: 'B' }, subtitle: null, sortOrder: 2 },
  { atAcorns: 1500, rewardCode: 'C', title: { uz: 'C' }, subtitle: null, sortOrder: 3 },
];

const streak: StreakReward[] = [
  {
    streakDays: 7,
    rewardCode: null,
    giftBoxCode: 'BOX',
    title: { uz: '7' },
    repeatable: true,
    sortOrder: 1,
  },
  {
    streakDays: 30,
    rewardCode: 'P',
    giftBoxCode: null,
    title: { uz: '30' },
    repeatable: false,
    sortOrder: 2,
  },
];

describe('roadView', () => {
  it('identifikator chegaradan olinadi', () => {
    expect(roadView(road, 0, new Set())[0].rewardId).toBe('road-300');
  });

  it('berilganlar CLAIMED, yetib kelinmagan birinchisi NEXT', () => {
    const view = roadView(road, 1240, new Set(['road-300', 'road-1000']));
    expect(view.map((step) => step.status)).toEqual(['CLAIMED', 'CLAIMED', 'NEXT']);
    expect(view[2].progress).toBe(0.83);
  });

  it('NEXT faqat bitta bo‘ladi', () => {
    const view = roadView(road, 0, new Set());
    expect(view.map((step) => step.status)).toEqual(['NEXT', 'LOCKED', 'LOCKED']);
  });

  it('chegara o‘tilgan, lekin hali berilmagan qadam — READY', () => {
    // Berish heartbeat'da bo'ladi; o'qish so'rovi hech narsa bermaydi.
    const view = roadView(road, 1240, new Set());
    expect(view.map((step) => step.status)).toEqual(['READY', 'READY', 'NEXT']);
  });

  it('chegaraga aniq teng qiymat ham yetgan hisoblanadi', () => {
    expect(roadView(road, 300, new Set())[0].status).toBe('READY');
  });

  it('progress faqat NEXT da bo‘ladi', () => {
    const view = roadView(road, 1240, new Set(['road-300', 'road-1000']));
    expect(view[0].progress).toBeUndefined();
    expect(view[2].progress).toBeDefined();
  });

  it('bo‘sh yo‘l — bo‘sh ro‘yxat', () => {
    expect(roadView([], 500, new Set())).toEqual([]);
  });
});

describe('nextReward', () => {
  it('dizayndagi misol: 1240 → 1500 gacha 260 qoldi', () => {
    expect(nextReward(road, 1240)).toEqual({
      rewardId: 'road-1500',
      title: { uz: 'C' },
      atAcorns: 1500,
      remaining: 260,
      progress: 0.83,
    });
  });

  it('hammasi olingan bo‘lsa null', () => {
    expect(nextReward(road, 99_999)).toBeNull();
  });

  it('bo‘sh yo‘lda null', () => {
    expect(nextReward([], 100)).toBeNull();
  });
});

describe('streakView', () => {
  it('joriy seriya bo‘yicha ochiladi', () => {
    // `best` ishlatilsa, 30 kunga yetib keyin uzgan odamga
    // "Tayyor!" ko'rsatilar, berish mantiqi esa bermasdi.
    const view = streakView(streak, 3, new Set());
    expect(view.map((item) => item.status)).toEqual(['LOCKED', 'LOCKED']);
    expect(view.every((item) => item.current === 3)).toBe(true);
  });

  it('chegaraga yetganda READY', () => {
    expect(streakView(streak, 7, new Set()).map((i) => i.status)).toEqual(['READY', 'LOCKED']);
  });

  it('berilgani CLAIMED', () => {
    const view = streakView(streak, 7, new Set([streakRewardId(streak[0], 1)]));
    expect(view.map((item) => item.status)).toEqual(['CLAIMED', 'LOCKED']);
  });

  it('takrorlanadigan sovg‘a keyingi tsiklda yana READY', () => {
    // Q8: 7 kunlik quti har 7 kunda qayta beriladi — 1-tsikl
    // olingani 2-tsiklni "Olindi" qilib qo'ymasligi kerak.
    const view = streakView(streak, 14, new Set([streakRewardId(streak[0], 1)]));
    expect(view[0].status).toBe('READY');
  });

  it('ko‘rinish identifikatorida tsikl bo‘lmaydi', () => {
    expect(streakView(streak, 14, new Set())[0].rewardId).toBe('streak-7');
  });

  it('yetib kelinmagani LOCKED', () => {
    expect(streakView(streak, 0, new Set()).map((i) => i.status)).toEqual(['LOCKED', 'LOCKED']);
  });

  it('identifikator kun bo‘yicha barqaror', () => {
    expect(streakRewardId(streak[0])).toBe('streak-7');
    expect(streakRewardId(streak[0], 2)).toBe('streak-7-2');
  });
});

describe('cycleOf', () => {
  it('takrorlanadigan sovg‘ada seriya uzunligiga qarab o‘sadi', () => {
    expect(cycleOf(streak[0], 7)).toBe(1);
    expect(cycleOf(streak[0], 13)).toBe(1);
    expect(cycleOf(streak[0], 14)).toBe(2);
    expect(cycleOf(streak[0], 21)).toBe(3);
  });

  it('chegaraga yetmaganda ham kamida 1', () => {
    expect(cycleOf(streak[0], 0)).toBe(1);
  });

  it('takrorlanmaydigan sovg‘ada doim 1', () => {
    expect(cycleOf(streak[1], 300)).toBe(1);
  });
});

describe('roadStepId', () => {
  it('chegara bo‘yicha — bir xil sovg‘a ikki qadamda ajraladi', () => {
    // Kod bo'yicha belgilansa, birinchisi berilgach ikkinchisi
    // ham "Olindi" bo'lib ko'rinar va hech qachon berilmasdi.
    const duplicated = [road[0], { ...road[1], rewardCode: 'A' }];
    expect(duplicated.map(roadStepId)).toEqual(['road-300', 'road-1000']);
    const view = roadView(duplicated, 2000, new Set(['road-300']));
    expect(view.map((step) => step.status)).toEqual(['CLAIMED', 'READY']);
  });
});

describe('roadView — berilmaydigan sovg‘a', () => {
  const grantable = (code: string) => code !== 'B';

  it('chegaradan o‘tgan, lekin berilmaydigan qadam LOCKED', () => {
    // `READY` bo'lsa, foydalanuvchi hech qachon kelmaydigan
    // sovg'ani abadiy kutib turardi.
    const view = roadView(road, 2000, new Set(), grantable);
    expect(view.map((step) => step.status)).toEqual(['READY', 'LOCKED', 'READY']);
  });

  it('ro‘yxatdan tushmaydi — "KEYINGI SOVG‘A" kartasi chiqishi kerak', () => {
    const view = roadView(road, 500, new Set(), grantable);
    expect(view).toHaveLength(3);
    expect(view[1].status).toBe('NEXT');
  });

  it('allaqachon berilgani CLAIMED bo‘lib qoladi', () => {
    const view = roadView(road, 2000, new Set(['road-1000']), grantable);
    expect(view[1].status).toBe('CLAIMED');
  });
});

describe('streakView — berilmaydigan sovg‘a', () => {
  it('berilmaydigan sovg‘a chegaradan o‘tgach ham LOCKED', () => {
    const view = streakView(streak, 30, new Set(), (reward) => reward.streakDays !== 30);
    expect(view.map((item) => item.status)).toEqual(['READY', 'LOCKED']);
  });

  it('allaqachon berilgani CLAIMED bo‘lib qoladi', () => {
    const view = streakView(streak, 30, new Set([streakRewardId(streak[1], 1)]), () => false);
    expect(view[1].status).toBe('CLAIMED');
  });
});
