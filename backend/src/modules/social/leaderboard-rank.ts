import { NextTarget, TieBreak } from './leaderboard-settings';

/**
 * Reyting tartibi va "keyingi maqsad" (BACKEND_API.md §3.14).
 *
 * Sof funksiyalar: baza so'rovi natijasini qabul qiladi va
 * javobdagi tartibni yasaydi. Shu sababli tenglik, trend va
 * maqsad hisobi bazasiz sinaladi.
 */
export interface RankRow {
  userId: string;
  points: number;
  /** Shu ochkoga yetgan moment (ms) — tenglikda birinchi yetgan oldinda. */
  reachedAt: number;
  /** Davrdagi valid daqiqalar — `MORE_MINUTES` tenglik qoidasi uchun. */
  minutes: number;
  /** Kecha kun yopilgandagi ochko — trend uchun. */
  pointsBefore: number;
  reachedBefore: number;
  minutesBefore: number;
  /**
   * Ro'yxatga kiradimi: bloklangan, `HIDDEN` (global) yoki
   * `minMinutesToAppear` ga yetmagan foydalanuvchi kirmaydi va
   * **o'rin ham olmaydi** (§3.14: bunday odamda `rank: null`).
   */
  eligible: boolean;
}

export type Trend = 'UP' | 'SAME' | 'DOWN';

export interface RankedRow extends RankRow {
  /** 1 dan boshlanadi; ro'yxatga kirmaganda `null`. */
  rank: number | null;
  trend: Trend;
}

export type NextTargetView =
  | { type: 'USER'; userName: string; pointsNeeded: number }
  | { type: 'TOP_N'; value: number; pointsNeeded: number }
  | { type: 'TOP_PERCENT'; value: number; pointsNeeded: number };

/**
 * Qatorlarni tartiblaydi va o'rin beradi.
 *
 * Trend kecha yopilgan holatga nisbatan: o'sha paytdagi
 * tartibda qaysi o'rinda bo'lgani bilan solishtiriladi
 * (§3.14: ma'lumot bo'lmasa `SAME`).
 */
export function rankRows(rows: readonly RankRow[], tieBreak: TieBreak): RankedRow[] {
  const eligible = rows.filter((row) => row.eligible);
  const order = [...eligible].sort(compare(tieBreak, false));
  const rankOf = new Map(order.map((row, index) => [row.userId, index + 1]));

  // Kechagi tartib **shu kungi** ro'yxat bo'yicha: kecha kim
  // ko'rinarli bo'lgani saqlanmaydi, bugungi to'plam esa
  // trendni hisoblash uchun yetarli yaqinlik.
  const before = [...eligible].filter((row) => row.pointsBefore > 0).sort(compare(tieBreak, true));
  const rankBefore = new Map(before.map((row, index) => [row.userId, index + 1]));

  return rows.map((row) => {
    const rank = rankOf.get(row.userId) ?? null;
    return { ...row, rank, trend: trendOf(rank, rankBefore.get(row.userId)) };
  });
}

function compare(tieBreak: TieBreak, previous: boolean) {
  return (a: RankRow, b: RankRow): number => {
    const points = previous ? b.pointsBefore - a.pointsBefore : b.points - a.points;
    if (points !== 0) return points;

    if (tieBreak === 'MORE_MINUTES') {
      const minutes = previous ? b.minutesBefore - a.minutesBefore : b.minutes - a.minutes;
      if (minutes !== 0) return minutes;
    }

    const reached = previous ? a.reachedBefore - b.reachedBefore : a.reachedAt - b.reachedAt;
    if (reached !== 0) return reached;

    // Oxirgi chora — barqaror tartib: bir xil ochko va bir xil
    // vaqtda ro'yxat har so'rovda boshqacha kelmasin.
    return a.userId < b.userId ? -1 : 1;
  };
}

function trendOf(rank: number | null, before: number | undefined): Trend {
  if (rank === null || before === undefined) return 'SAME';
  if (rank < before) return 'UP';
  return rank > before ? 'DOWN' : 'SAME';
}

/**
 * `me.nextTarget` (§4.1).
 *
 * `null` **faqat** foydalanuvchi birinchi o'rinda bo'lganda —
 * ilova uni "Siz peshqadamsiz!" deb ko'rsatadi. `NONE` rejimida
 * maydon umuman qaytmaydi (`undefined`).
 */
/**
 * Yetishmayotgan ochko — **oddiy ayirma** (dizayndagi
 * "Madinaga yetish uchun 44 yong'oq": 312 − 268). Teng bo'lsa
 * bittaga yaxlitlanadi: "0 yong'oq qoldi" ma'nosiz.
 */
export function nextTargetOf(
  ordered: readonly RankedRow[],
  me: RankedRow | null,
  target: NextTarget,
  nameOf: (row: RankedRow) => string,
): NextTargetView | null | undefined {
  if (target.mode === 'NONE') return undefined;

  const myPoints = me?.points ?? 0;
  const ranked = ordered.filter((row) => row.rank !== null);
  if (me?.rank === 1) return null;

  if (target.mode === 'TOP_N' || target.mode === 'TOP_PERCENT') {
    const position =
      target.mode === 'TOP_N'
        ? (target.value ?? 1)
        : Math.max(1, Math.ceil((ranked.length * (target.value ?? 100)) / 100));

    // Chegara ichidamiz yoki ro'yxat hali shunchalik uzun emas —
    // "Top 1000 gacha 0 yong'oq" ma'nosiz, shuning uchun yuqoridagi
    // foydalanuvchiga o'tiladi (§4.1).
    const inside = me?.rank !== null && me?.rank !== undefined && me.rank <= position;
    if (!inside && ranked.length >= position) {
      const edge = ranked[position - 1];
      return {
        type: target.mode === 'TOP_N' ? 'TOP_N' : 'TOP_PERCENT',
        value: target.value ?? 0,
        pointsNeeded: Math.max(1, edge.points - myPoints),
      };
    }
  }

  // `NEXT_USER` (va chegara ichidagi `TOP_*`): bitta yuqoridagi
  // foydalanuvchi; o'rinsiz bo'lsak — ro'yxatning eng pastkisi.
  const above = me?.rank ? ranked[me.rank - 2] : ranked[ranked.length - 1];
  if (!above) return null;

  // Ro'yxatga kirmagan odam (yashirin, chetlatilgan yoki daqiqasi
  // yetmagan) ochko bo'yicha allaqachon oldinda bo'lishi mumkin.
  // "1 yong'oq qoldi" deyish yolg'on bo'lardi — maqsad yo'q.
  if (!me?.rank && above.points <= myPoints) return null;

  return {
    type: 'USER',
    userName: nameOf(above),
    pointsNeeded: Math.max(1, above.points - myPoints),
  };
}
