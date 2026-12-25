import { GiftBoxContent } from './gift-box-rules';
import { availableContents, pickWeighted } from './gift-pool';

const contents: GiftBoxContent[] = [
  { rewardCode: 'A', weight: 50 },
  { rewardCode: 'B', weight: 30 },
  { rewardCode: 'C', weight: 20 },
];

describe('pickWeighted', () => {
  it.each([
    [0, 'A'],
    [0.49, 'A'],
    [0.5, 'B'],
    [0.79, 'B'],
    [0.8, 'C'],
    [0.999, 'C'],
  ])('random=%s → %s', (random, expected) => {
    expect(pickWeighted(contents, () => random)?.rewardCode).toBe(expected);
  });

  it('bitta band — doim o‘sha', () => {
    const single = [{ rewardCode: 'ONLY', weight: 1 }];
    expect(pickWeighted(single, () => 0.999)?.rewardCode).toBe('ONLY');
  });

  it('bo‘sh ro‘yxatda null', () => {
    expect(pickWeighted([], () => 0.5)).toBeNull();
  });

  it('taqsimot og‘irliklarga mos keladi', () => {
    // 50/30/20 — 10 000 tanlovda og'ish 3% dan oshmasligi kerak.
    let seed = 1;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const counts: Record<string, number> = { A: 0, B: 0, C: 0 };
    for (let i = 0; i < 10_000; i += 1) {
      counts[pickWeighted(contents, random)!.rewardCode] += 1;
    }
    expect(counts.A / 10_000).toBeCloseTo(0.5, 1);
    expect(counts.B / 10_000).toBeCloseTo(0.3, 1);
    expect(counts.C / 10_000).toBeCloseTo(0.2, 1);
  });
});

describe('availableContents', () => {
  const all = { isAvailable: () => true, hasStock: () => true };

  it('hammasi yaroqli bo‘lsa o‘zgarmaydi', () => {
    expect(availableContents(contents, all)).toEqual(contents);
  });

  it('arxivlangan sovg‘a chiqariladi', () => {
    const result = availableContents(contents, { ...all, isAvailable: (code) => code !== 'B' });
    expect(result.map((item) => item.rewardCode)).toEqual(['A', 'C']);
  });

  it('zaxirasi tugagani chiqariladi', () => {
    const result = availableContents(contents, { ...all, hasStock: (code) => code === 'A' });
    expect(result.map((item) => item.rewardCode)).toEqual(['A']);
  });

  it('hammasi chiqarilsa bo‘sh — quti ochilmaydi', () => {
    expect(availableContents(contents, { ...all, isAvailable: () => false })).toEqual([]);
  });
});
