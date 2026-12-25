import 'dart:math' as math;

import 'package:flutter/foundation.dart';

import '../../../core/utils/localized_text.dart';
import 'gamification_models.dart';

// Gamification ekranlari uchun ma'lumot modellari. Har biri
// docs/v2/BACKEND_API.md dagi javob shakliga mos `fromJson` bilan —
// backend tayyor bo'lganda faqat ma'lumot manbai almashadi.

int _int(Object? v, [int d = 0]) => v is num ? v.toInt() : d;
double _double(Object? v, [double d = 0]) => v is num ? v.toDouble() : d;
Map<String, dynamic> _map(Object? v) =>
    v is Map ? v.cast<String, dynamic>() : const <String, dynamic>{};
List<Map<String, dynamic>> _list(Object? v) => [
  for (final e in (v is List ? v : const [])) _map(e),
];
LocalizedText? _text(Object? v) => v == null ? null : LocalizedText.fromJson(v);
DateTime? _date(Object? v) => v == null ? null : DateTime.tryParse('$v');

// ─────────────────────────────── Statistika ───────────────────────────────

enum GamStatsPeriod { week, month, year }

/// Grafik ustuni: kun (hafta/oy) yoki oy (yil).
@immutable
class GamStatsBucket {
  const GamStatsBucket({
    required this.key,
    required this.minutes,
    required this.goalMet,
  });

  /// `2026-10-12` (kun) yoki `2026-10` (oy).
  final String key;

  /// Kunlik daqiqa; yil davrida — oy bo'yicha kunlik o'rtacha.
  final int minutes;
  final bool goalMet;

  DateTime get date =>
      DateTime.tryParse(key.length == 7 ? '$key-01' : key) ?? DateTime.now();

  factory GamStatsBucket.fromJson(Map<String, dynamic> j) => GamStatsBucket(
    key: '${j['key']}',
    minutes: _int(j['minutes'] ?? j['avgMinutesPerDay']),
    goalMet: j['goalMet'] == true,
  );
}

/// `GET /me/stats?period=week|month|year`.
@immutable
class GamStats {
  const GamStats({
    required this.period,
    required this.goalMinutes,
    required this.totalMinutes,
    required this.pages,
    required this.booksFinished,
    required this.buckets,
  });

  final GamStatsPeriod period;
  final int goalMinutes;
  final int totalMinutes;
  final int pages;
  final int booksFinished;
  final List<GamStatsBucket> buckets;

  factory GamStats.fromJson(Map<String, dynamic> j) {
    final totals = _map(j['totals']);
    return GamStats(
      period: switch ('${j['period']}') {
        'month' => GamStatsPeriod.month,
        'year' => GamStatsPeriod.year,
        _ => GamStatsPeriod.week,
      },
      goalMinutes: _int(j['goalMinutes'], 20),
      totalMinutes: _int(totals['minutes']),
      pages: _int(totals['pages']),
      booksFinished: _int(totals['booksFinished']),
      buckets: [
        for (final b in _list(j['buckets'])) GamStatsBucket.fromJson(b),
      ],
    );
  }
}

/// `GET /me/challenges/yearly`.
@immutable
class GamYearlyChallenge {
  const GamYearlyChallenge({
    required this.year,
    required this.targetBooks,
    required this.finishedBooks,
    required this.aheadBy,
    required this.completed,
  });

  final int year;
  final int targetBooks;
  final int finishedBooks;

  /// Musbat — rejadan oldinda, manfiy — ortda.
  final int aheadBy;
  final bool completed;

  double get progress =>
      targetBooks <= 0 ? 0 : (finishedBooks / targetBooks).clamp(0.0, 1.0);

  factory GamYearlyChallenge.fromJson(Map<String, dynamic> j) =>
      GamYearlyChallenge(
        year: _int(j['year'], 2026),
        targetBooks: _int(j['targetBooks'], 24),
        finishedBooks: _int(j['finishedBooks']),
        aheadBy: _int(j['aheadBy']),
        completed: j['completed'] == true,
      );
}

// ──────────────────────────────── Nishonlar ───────────────────────────────

/// Ochilgan nishon ko'rinishi: dizayndagi `on` (oltin) yoki `blue`.
enum GamBadgeStyle { gold, blue }

@immutable
class GamBadge {
  const GamBadge({
    required this.code,
    required this.name,
    required this.description,
    required this.icon,
    required this.style,
    required this.current,
    required this.target,
    this.unlockedAt,
    this.rarityPercent,
    this.rewardAcorns = 20,
    this.iconUrl,
  });

  final String code;
  final LocalizedText name;

  /// Shart / izoh ("5 ta audiokitob tinglang").
  final LocalizedText description;

  /// Mahalliy ikonka kaliti (`flame`, `check`, `moon`…). [iconUrl] bo'lsa
  /// — u ustun.
  final String icon;
  final String? iconUrl;
  final GamBadgeStyle style;
  final int current;
  final int target;
  final DateTime? unlockedAt;
  final int? rarityPercent;
  final int rewardAcorns;

  bool get unlocked => unlockedAt != null;
  double get progress => target <= 0 ? 0 : (current / target).clamp(0.0, 1.0);

  /// Qulfli va boshlangan — progress chizig'i ko'rinadi.
  bool get showsProgress => !unlocked && current > 0 && target > 1;

  factory GamBadge.fromJson(Map<String, dynamic> j) {
    final p = _map(j['progress']);
    return GamBadge(
      code: '${j['code']}',
      name: LocalizedText.fromJson(j['name']),
      description: LocalizedText.fromJson(j['description']),
      icon: '${j['icon'] ?? 'star'}',
      iconUrl: j['iconUrl'] as String?,
      style: '${j['style']}'.toUpperCase() == 'BLUE'
          ? GamBadgeStyle.blue
          : GamBadgeStyle.gold,
      current: _int(p['current']),
      target: _int(p['target'], 1),
      unlockedAt: _date(j['unlockedAt']),
      rarityPercent: j['rarityPercent'] is num
          ? (j['rarityPercent'] as num).toInt()
          : null,
      rewardAcorns: _int(j['rewardAcorns'], 20),
    );
  }
}

/// `GET /me/badges`.
@immutable
class GamBadgeList {
  const GamBadgeList({
    required this.unlocked,
    required this.total,
    required this.items,
  });

  final int unlocked;
  final int total;
  final List<GamBadge> items;

  /// Yutuqlar ekranidagi 6 ta: oxirgi ochilgan 3 ta + boshlangan qulfli 3 ta
  /// (biri yetmasa — ikkinchisidan to'ldiriladi).
  List<GamBadge> get preview {
    final open = items.where((b) => b.unlocked).toList()
      ..sort((a, b) => b.unlockedAt!.compareTo(a.unlockedAt!));
    final locked = [
      ...items.where((b) => !b.unlocked && b.current > 0),
      ...items.where((b) => !b.unlocked && b.current <= 0),
    ];
    final takeOpen = math.min(3, open.length);
    final takeLocked = math.min(6 - takeOpen, locked.length);
    final extraOpen = math.min(
      6 - takeOpen - takeLocked,
      open.length - takeOpen,
    );
    return [...open.take(takeOpen + extraOpen), ...locked.take(takeLocked)];
  }

  GamBadge? byCode(String code) {
    for (final b in items) {
      if (b.code == code) return b;
    }
    return null;
  }

  factory GamBadgeList.fromJson(Map<String, dynamic> j) => GamBadgeList(
    unlocked: _int(j['unlocked']),
    total: _int(j['total']),
    items: [for (final b in _list(j['items'])) GamBadge.fromJson(b)],
  );
}

// ──────────────────────────────── Reyting ─────────────────────────────────

enum LbScope { friends, global }

enum LbPeriod { week, month, year }

enum LbTrend { up, same, down }

enum LbTargetType { user, topN, topPercent }

@immutable
class LbEntry {
  const LbEntry({
    required this.rank,
    required this.userId,
    required this.displayName,
    required this.initials,
    required this.points,
    this.avatarUrl,
    this.subtitle,
    this.trend = LbTrend.same,
    this.isMe = false,
    this.tone,
  });

  final int rank;
  final String userId;
  final String displayName;
  final String initials;

  /// `http…` yoki `assets/…` (mock).
  final String? avatarUrl;
  final int points;
  final LocalizedText? subtitle;
  final LbTrend trend;
  final bool isMe;

  /// Bosh harfli avatar rangi (`blue|accent|success|violet`). Berilmasa —
  /// [userId] dan hisoblanadi.
  final String? tone;

  factory LbEntry.fromJson(Map<String, dynamic> j) => LbEntry(
    rank: _int(j['rank']),
    userId: '${j['userId']}',
    displayName: '${j['displayName'] ?? ''}',
    initials: '${j['initials'] ?? ''}',
    avatarUrl: j['avatarUrl'] as String?,
    points: _int(j['points']),
    subtitle: _text(j['subtitle']),
    trend: switch ('${j['trend']}'.toUpperCase()) {
      'UP' => LbTrend.up,
      'DOWN' => LbTrend.down,
      _ => LbTrend.same,
    },
    isMe: j['isMe'] == true,
    tone: j['tone'] as String?,
  );
}

/// "Madinaga yetish uchun 44 yong'oq" / "Top 1000'gacha 64 yong'oq qoldi".
@immutable
class LbNextTarget {
  const LbNextTarget({
    required this.type,
    required this.pointsNeeded,
    this.value = 0,
    this.userName,
  });

  final LbTargetType type;
  final int pointsNeeded;

  /// TOP_N → 1000, TOP_PERCENT → 10.
  final int value;

  /// USER turida — yetib olinadigan foydalanuvchi.
  final String? userName;

  factory LbNextTarget.fromJson(Map<String, dynamic> j) => LbNextTarget(
    type: switch ('${j['type']}'.toUpperCase()) {
      'TOP_N' => LbTargetType.topN,
      'TOP_PERCENT' => LbTargetType.topPercent,
      _ => LbTargetType.user,
    },
    pointsNeeded: _int(j['pointsNeeded']),
    value: _int(j['value']),
    userName: j['userName'] as String?,
  );
}

@immutable
class LbPrizeBanner {
  const LbPrizeBanner({
    required this.text,
    this.eyebrow,
    this.hasPrizes = false,
  });

  final LocalizedText? eyebrow;
  final LocalizedText text;

  /// "Sovrinlar ›" havolasi ko'rinadimi.
  final bool hasPrizes;

  factory LbPrizeBanner.fromJson(Map<String, dynamic> j) => LbPrizeBanner(
    eyebrow: _text(j['eyebrow']),
    text: LocalizedText.fromJson(j['text']),
    hasPrizes: j['prizesUrl'] != null,
  );
}

/// `GET /leaderboards?scope=&period=`.
@immutable
class GamLeaderboard {
  const GamLeaderboard({
    required this.scope,
    required this.period,
    required this.remainingDays,
    required this.participants,
    required this.items,
    required this.meRank,
    required this.mePoints,
    this.prizeBanner,
    this.nextTarget,
  });

  final LbScope scope;
  final LbPeriod period;
  final int remainingDays;
  final int participants;
  final LbPrizeBanner? prizeBanner;
  final List<LbEntry> items;

  /// `null` — foydalanuvchi reytingda ko'rinmaydi (global'da yashirin yoki
  /// hali ochko yo'q); ilova "—" chizadi.
  final int? meRank;
  final int mePoints;
  final LbNextTarget? nextTarget;

  LbEntry? get me {
    for (final e in items) {
      if (e.isMe) return e;
    }
    return null;
  }

  factory GamLeaderboard.fromJson(Map<String, dynamic> j) {
    final me = _map(j['me']);
    final banner = j['prizeBanner'];
    final target = me['nextTarget'];
    return GamLeaderboard(
      scope: '${j['scope']}' == 'global' ? LbScope.global : LbScope.friends,
      period: switch ('${j['period']}') {
        'month' => LbPeriod.month,
        'year' => LbPeriod.year,
        _ => LbPeriod.week,
      },
      remainingDays: _int(j['remainingDays']),
      participants: _int(j['participants']),
      prizeBanner: banner is Map ? LbPrizeBanner.fromJson(_map(banner)) : null,
      items: [for (final e in _list(j['items'])) LbEntry.fromJson(e)],
      meRank: me['rank'] is num ? (me['rank'] as num).toInt() : null,
      mePoints: _int(me['points']),
      nextTarget: target is Map ? LbNextTarget.fromJson(_map(target)) : null,
    );
  }
}

/// Sovrin turi — o'ng tomondagi ikonka uchun.
enum PrizeKind { gold, acorns, badge, book, meeting }

@immutable
class PrizeTier {
  const PrizeTier({
    required this.rankFrom,
    required this.rankTo,
    required this.title,
    required this.kind,
    this.subtitle,
    this.topN,
  });

  final int rankFrom;
  final int rankTo;

  /// "Top 100" kabi oraliq (rankFrom/rankTo o'rniga).
  final int? topN;
  final LocalizedText title;
  final LocalizedText? subtitle;
  final PrizeKind kind;

  /// "1", "2–3", "4–10", "Top 100".
  String get rankLabel {
    if (topN != null) return 'Top $topN';
    if (rankFrom == rankTo) return '$rankFrom';
    return '$rankFrom–$rankTo';
  }

  factory PrizeTier.fromJson(Map<String, dynamic> j) => PrizeTier(
    rankFrom: _int(j['rankFrom'], 1),
    rankTo: _int(j['rankTo'], _int(j['rankFrom'], 1)),
    topN: j['topN'] is num ? (j['topN'] as num).toInt() : null,
    title: LocalizedText.fromJson(j['title']),
    subtitle: _text(j['subtitle']),
    kind: switch ('${j['kind']}'.toUpperCase()) {
      'ACORNS' => PrizeKind.acorns,
      'BADGE' => PrizeKind.badge,
      'BOOK' => PrizeKind.book,
      'MEETING' => PrizeKind.meeting,
      _ => PrizeKind.gold,
    },
  );
}

/// `GET /leaderboards/prizes?period=`.
@immutable
class GamPrizeTable {
  const GamPrizeTable({
    required this.period,
    required this.title,
    required this.subtitle,
    required this.tiers,
    required this.rules,
    this.disclaimer,
  });

  final LbPeriod period;
  final LocalizedText title;
  final LocalizedText subtitle;
  final List<PrizeTier> tiers;
  final List<LocalizedText> rules;
  final LocalizedText? disclaimer;

  factory GamPrizeTable.fromJson(Map<String, dynamic> j) => GamPrizeTable(
    period: '${j['period']}' == 'year' ? LbPeriod.year : LbPeriod.month,
    title: LocalizedText.fromJson(j['title']),
    subtitle: LocalizedText.fromJson(j['subtitle']),
    tiers: [for (final t in _list(j['tiers'])) PrizeTier.fromJson(t)],
    rules: [
      for (final r in (j['rules'] as List? ?? const []))
        LocalizedText.fromJson(r),
    ],
    disclaimer: _text(j['disclaimer']),
  );
}

/// G'olib sovg'asi (V2LeaderWin) — `GET /me/leaderboard-awards`.
@immutable
class GamAwardReward {
  const GamAwardReward({
    required this.kind,
    required this.title,
    this.subtitle,
  });

  final PrizeKind kind;
  final LocalizedText title;
  final LocalizedText? subtitle;

  factory GamAwardReward.fromJson(Map<String, dynamic> j) => GamAwardReward(
    kind: switch ('${j['kind']}'.toUpperCase()) {
      'ACORNS' => PrizeKind.acorns,
      'BADGE' => PrizeKind.badge,
      'BOOK' => PrizeKind.book,
      'MEETING' => PrizeKind.meeting,
      _ => PrizeKind.gold,
    },
    title: LocalizedText.fromJson(j['title']),
    subtitle: _text(j['subtitle']),
  );
}

@immutable
class GamLeaderboardAward {
  const GamLeaderboardAward({
    required this.id,
    required this.scope,
    required this.period,
    required this.periodLabel,
    required this.rank,
    required this.points,
    required this.participants,
    required this.rewards,
    this.claimed = false,
  });

  final String id;
  final LbScope scope;
  final LbPeriod period;

  /// "OKTABR 2026".
  final LocalizedText periodLabel;
  final int rank;
  final int points;
  final int participants;
  final List<GamAwardReward> rewards;
  final bool claimed;

  factory GamLeaderboardAward.fromJson(Map<String, dynamic> j) =>
      GamLeaderboardAward(
        id: '${j['id']}',
        scope: '${j['scope']}' == 'friends' ? LbScope.friends : LbScope.global,
        period: switch ('${j['period']}') {
          'week' => LbPeriod.week,
          'year' => LbPeriod.year,
          _ => LbPeriod.month,
        },
        periodLabel: LocalizedText.fromJson(j['periodLabel']),
        rank: _int(j['rank'], 1),
        points: _int(j['points']),
        participants: _int(j['participants']),
        rewards: [
          for (final r in _list(j['rewards'])) GamAwardReward.fromJson(r),
        ],
        claimed: '${j['status']}'.toUpperCase() == 'CLAIMED',
      );
}

// ──────────────────────────────── Sovg'alar ───────────────────────────────

enum GamRewardStatus { locked, next, ready, claimed, expired }

GamRewardStatus _status(Object? v) => switch ('$v'.toUpperCase()) {
  'NEXT' => GamRewardStatus.next,
  'READY' => GamRewardStatus.ready,
  'CLAIMED' => GamRewardStatus.claimed,
  'EXPIRED' => GamRewardStatus.expired,
  _ => GamRewardStatus.locked,
};

/// Sovg'alar yo'lidagi qadam.
@immutable
class GamRoadReward {
  const GamRoadReward({
    required this.rewardId,
    required this.atAcorns,
    required this.title,
    required this.status,
    this.subtitle,
    this.progress = 0,
  });

  final String rewardId;
  final int atAcorns;
  final LocalizedText title;
  final LocalizedText? subtitle;
  final GamRewardStatus status;
  final double progress;

  factory GamRoadReward.fromJson(Map<String, dynamic> j) => GamRoadReward(
    rewardId: '${j['rewardId']}',
    atAcorns: _int(j['atAcorns']),
    title: LocalizedText.fromJson(j['title']),
    subtitle: _text(j['subtitle']),
    status: _status(j['status']),
    progress: _double(j['progress']),
  );
}

@immutable
class GamStreakReward {
  const GamStreakReward({
    required this.rewardId,
    required this.streakDays,
    required this.title,
    required this.status,
    required this.current,
  });

  final String rewardId;
  final int streakDays;
  final LocalizedText title;
  final GamRewardStatus status;
  final int current;

  factory GamStreakReward.fromJson(Map<String, dynamic> j) => GamStreakReward(
    rewardId: '${j['rewardId']}',
    streakDays: _int(j['streakDays']),
    title: LocalizedText.fromJson(j['title']),
    status: _status(j['status']),
    current: _int(j['current']),
  );
}

/// Ochilmagan sovg'a qutisi.
@immutable
class GamGift {
  const GamGift({
    required this.giftId,
    required this.title,
    required this.eyebrow,
  });

  final String giftId;

  /// "7 kunlik seriya sovg'asi".
  final LocalizedText title;

  /// "7 KUNLIK SERIYA".
  final LocalizedText eyebrow;

  factory GamGift.fromJson(Map<String, dynamic> j) => GamGift(
    giftId: '${j['giftId']}',
    title: LocalizedText.fromJson(j['title']),
    eyebrow: LocalizedText.fromJson(j['eyebrow'] ?? j['title']),
  );
}

enum GamInventoryType {
  streakFreeze,
  subscriptionTrial,
  promoCode,
  physicalItem,
  other,
}

GamInventoryType _invType(Object? v) => switch ('$v'.toUpperCase()) {
  'STREAK_FREEZE' => GamInventoryType.streakFreeze,
  'SUBSCRIPTION_TRIAL' ||
  'SUBSCRIPTION_GRANT' => GamInventoryType.subscriptionTrial,
  'PROMO_CODE' => GamInventoryType.promoCode,
  'PHYSICAL_ITEM' => GamInventoryType.physicalItem,
  _ => GamInventoryType.other,
};

/// "Mening sovg'alarim" qatori.
@immutable
class GamInventoryItem {
  const GamInventoryItem({
    required this.id,
    required this.type,
    required this.title,
    required this.status,
    this.count = 1,
    this.activateBefore,
    this.code,
    this.percent,
    this.pendingFulfillment = false,
    this.frameCode,
  });

  final String id;
  final GamInventoryType type;
  final LocalizedText title;
  final int count;
  final GamRewardStatus status;
  final DateTime? activateBefore;

  /// `PROMO_CODE`: shaxsiy promokod va chegirma foizi (§3.11).
  final String? code;
  final int? percent;

  /// `PHYSICAL_ITEM` — `PENDING_FULFILLMENT` (operator bog'lanadi,
  /// yetkazib berish navbatida).
  final bool pendingFulfillment;

  /// `PROFILE_FRAME` sovg'asi — ochiladigan ramka kodi (`params.frameCode`).
  final String? frameCode;

  factory GamInventoryItem.fromJson(Map<String, dynamic> j) => GamInventoryItem(
    id: '${j['id']}',
    type: _invType(j['type']),
    title: LocalizedText.fromJson(j['title']),
    count: _int(j['count'], 1),
    status: '${j['status']}'.toUpperCase() == 'ACTIVE'
        ? GamRewardStatus.claimed
        : _status(j['status']),
    activateBefore: _date(j['activateBefore']),
    code: switch ('${j['code'] ?? ''}'.trim()) {
      '' => null,
      final c => c,
    },
    percent: j['percent'] == null ? null : _int(j['percent']),
    pendingFulfillment: '${j['status']}'.toUpperCase() == 'PENDING_FULFILLMENT',
    frameCode:
        switch ('${j['frameCode'] ?? (j['params'] is Map ? (j['params'] as Map)['frameCode'] : null) ?? ''}'
            .trim()) {
          '' => null,
          final c => c,
        },
  );
}

/// `GET /me/rewards`.
@immutable
class GamRewardsOverview {
  const GamRewardsOverview({
    required this.acornsTotal,
    required this.readyGifts,
    required this.road,
    required this.streakRewards,
    required this.inventory,
    this.next,
    this.rules = const [],
  });

  /// "Qoidalar" varag'i (`rules[]`, jonli serverda `GET /me/rewards` ichida).
  final List<LocalizedText> rules;

  final int acornsTotal;
  final GamRoadReward? next;
  final List<GamGift> readyGifts;
  final List<GamRoadReward> road;
  final List<GamStreakReward> streakRewards;
  final List<GamInventoryItem> inventory;

  factory GamRewardsOverview.fromJson(Map<String, dynamic> j) {
    final road = [for (final r in _list(j['road'])) GamRoadReward.fromJson(r)];
    GamRoadReward? next;
    for (final r in road) {
      if (r.status == GamRewardStatus.next) next = r;
    }
    return GamRewardsOverview(
      acornsTotal: _int(j['acornsTotal']),
      next: next,
      readyGifts: [for (final g in _list(j['readyGifts'])) GamGift.fromJson(g)],
      road: road,
      streakRewards: [
        for (final s in _list(j['streakRewards'])) GamStreakReward.fromJson(s),
      ],
      inventory: [
        for (final i in _list(j['inventory'])) GamInventoryItem.fromJson(i),
      ],
      rules: [
        for (final r in (j['rules'] as List? ?? const []))
          LocalizedText.fromJson(r),
      ],
    );
  }
}

/// `POST /me/gifts/:id/open` natijasi.
@immutable
class GamGiftResult {
  const GamGiftResult({
    required this.giftId,
    required this.type,
    required this.title,
    required this.message,
    this.count = 1,
  });

  final String giftId;
  final GamInventoryType type;
  final int count;

  /// "Seriya muzlatgich × 1".
  final LocalizedText title;
  final LocalizedText message;

  factory GamGiftResult.fromJson(Map<String, dynamic> j) {
    final r = _map(j['result']);
    return GamGiftResult(
      giftId: '${j['giftId']}',
      type: _invType(r['type']),
      count: _int(r['count'], 1),
      title: LocalizedText.fromJson(r['title']),
      message: LocalizedText.fromJson(r['message']),
    );
  }
}

/// `POST /me/invites`.
@immutable
class GamInvite {
  const GamInvite({
    required this.code,
    required this.link,
    required this.shareText,
    required this.rewardAcorns,
  });

  final String code;
  final String link;
  final LocalizedText shareText;
  final int rewardAcorns;

  factory GamInvite.fromJson(Map<String, dynamic> j) => GamInvite(
    code: '${j['code']}',
    link: '${j['link']}',
    shareText: LocalizedText.fromJson(j['shareText']),
    rewardAcorns: _int(j['rewardAcorns'], 50),
  );
}

// ─────────────────────────────── Yil yakuni ───────────────────────────────

/// `GET /me/wrapped?year=`.
@immutable
class GamWrapped {
  const GamWrapped({
    required this.year,
    required this.available,
    required this.topPercent,
    required this.booksFinished,
    required this.pages,
    required this.hours,
    required this.longestBookTitle,
    required this.longestBookHours,
    required this.longestBookDays,
    required this.favoriteCategory,
    required this.longestStreak,
    this.longestBookCover,
    this.longestBookMinutes = 0,
    this.availableFrom,
    this.availableUntil,
    this.reason,
    this.cards,
  });

  /// `available: false` bo'lganda — qachondan ochiladi.
  final DateTime? availableFrom;

  /// Oyna qachon yopiladi (`availableUntil`). Bugun undan keyin bo'lsa —
  /// "oyna ochilmagan" emas, "oyna yopildi".
  final DateTime? availableUntil;

  /// `available: false` sababi (server, faqat ikkita):
  /// - `ACTIVITY` — oyna ochiq, lekin yillik faollik `minActivityMinutes`
  ///   (standart 60) dan kam;
  /// - `WINDOW` — so'ralgan yil emas / bugun `availableFrom` dan oldin /
  ///   bugun `availableUntil` dan keyin (oyna yopilgan).
  final String? reason;

  /// Server tanlagan kartalar (tartib admin'da; qiymati yo'q kartalar —
  /// masalan `hours: 0` — chiqarib tashlangan): `TOP_PERCENT`, `BOOKS`,
  /// `PAGES`, `HOURS`, `LONGEST_BOOK`, `FAVORITE_CATEGORY`, `LONGEST_STREAK`.
  /// `null` — eski server, hammasi ko'rsatiladi.
  final Set<String>? cards;

  bool shows(String card) => cards?.contains(card) ?? true;

  bool get lowActivity => !available && reason == 'ACTIVITY';

  /// Oyna yopilgan (bugun `availableUntil` dan keyin) — "ochiladi" emas.
  bool get windowClosed =>
      !available &&
      !lowActivity &&
      availableUntil != null &&
      DateTime.now().isAfter(availableUntil!);

  final int year;
  final bool available;
  final int topPercent;
  final int booksFinished;
  final int pages;
  final int hours;
  final LocalizedText longestBookTitle;

  /// `http…` yoki `assets/…`.
  final String? longestBookCover;
  final int longestBookHours;

  /// Eng uzoq o'qilgan kitob — jami daqiqa (`hours` butun soatga
  /// yaxlitlangani uchun 1 soatdan kamda `hours: 0`; shunda daqiqa aniqroq).
  final int longestBookMinutes;
  final int longestBookDays;
  final LocalizedText favoriteCategory;
  final int longestStreak;

  factory GamWrapped.fromJson(Map<String, dynamic> j) {
    final book = _map(j['longestBook']);
    final cat = _map(j['favoriteCategory']);
    return GamWrapped(
      year: _int(j['year'], 2026),
      available: j['available'] != false,
      topPercent: _int(j['topPercent']),
      booksFinished: _int(j['booksFinished']),
      pages: _int(j['pages']),
      hours: _int(j['hours']),
      longestBookTitle: LocalizedText.fromJson(book['title']),
      longestBookCover: book['coverUrl'] as String?,
      longestBookHours: _int(book['hours']),
      longestBookMinutes: _int(book['minutes']),
      longestBookDays: _int(book['days']),
      favoriteCategory: LocalizedText.fromJson(cat['name']),
      longestStreak: _int(j['longestStreak']),
      availableFrom: _date(j['availableFrom']),
      availableUntil: _date(j['availableUntil']),
      reason: j['reason'] as String?,
      cards: j['cards'] is List
          ? {for (final c in j['cards'] as List) '$c'}
          : null,
    );
  }
}

// ───────────────────────────── Bayram hodisalari ──────────────────────────

/// `GOAL_REACHED` celebration payload (V2Celebration).
@immutable
class GoalReachedPayload {
  const GoalReachedPayload({
    required this.minutesToday,
    required this.goalMinutes,
    required this.streakDays,
    required this.acorns,
    required this.last7Days,
  });

  final int minutesToday;
  final int goalMinutes;
  final int streakDays;

  /// "+10 yong'oq".
  final int acorns;
  final List<GamStreakDay> last7Days;

  /// Joriy holatdan — "maqsad hozirgina bajarildi" deb hisoblab.
  ///
  /// [dayKey] — hodisa tegishli o'qish kuni (`YYYY-MM-DD`). Berilsa faqat
  /// o'sha kun bajarilgan deb belgilanadi (masalan, yarim tundan keyin
  /// sinxronlangan kechagi maqsad bugunni belgilamasin); berilmasa — bugun.
  factory GoalReachedPayload.fromSummary(GamSummary s, {String? dayKey}) {
    bool target(GamStreakDay d) =>
        dayKey == null ? d.status == GamDayStatus.today : d.dayKey == dayKey;
    return GoalReachedPayload(
      minutesToday: s.todayMinutes > s.goalMinutes
          ? s.todayMinutes
          : s.goalMinutes,
      goalMinutes: s.goalMinutes,
      streakDays: s.goalReached ? s.streakDays : s.streakDays + 1,
      acorns: s.goalRewardAcorns,
      // Maqsad hozirgina bajarildi — xulosa hali yangilanmagan bo'lsa ham
      // hodisa kuni bajarilgan bo'lib ko'rinsin.
      last7Days: [
        for (final d in s.last7Days)
          target(d)
              ? GamStreakDay(dayKey: d.dayKey, status: GamDayStatus.done)
              : d,
      ],
    );
  }
}

/// Hodisa vaqtidan o'qish kuni kaliti (`YYYY-MM-DD`; Toshkent, 03:00 da
/// almashadi — [gamReadingToday] bilan bir xil qoida).
String gamReadingDayKey(DateTime at) {
  final t = at.toUtc().add(const Duration(hours: 5 - 3));
  String two(int v) => v.toString().padLeft(2, '0');
  return '${t.year}-${two(t.month)}-${two(t.day)}';
}

/// Bayram hodisasi (`GET /me/celebrations`, sessiya javobidagi
/// `celebrations[]`). `payload` — tur bo'yicha (BACKEND_API §3.10).
@immutable
class GamCelebration {
  const GamCelebration({
    required this.id,
    required this.type,
    required this.display,
    required this.payload,
    this.priority = 0,
    this.createdAt,
  });

  final String id;

  /// `GOAL_REACHED | LEVEL_UP | BADGE_UNLOCKED | LEADERBOARD_WIN | …`.
  final String type;

  /// `MODAL | BANNER | TOAST`.
  final String display;
  final Map<String, dynamic> payload;
  final int priority;
  final DateTime? createdAt;

  factory GamCelebration.fromJson(Map<String, dynamic> j) => GamCelebration(
    id: '${j['id']}',
    type: '${j['type']}'.toUpperCase(),
    display: '${j['display'] ?? 'MODAL'}'.toUpperCase(),
    payload: _map(j['payload']),
    priority: _int(j['priority']),
    createdAt: _date(j['createdAt']),
  );

  /// `GOAL_REACHED` payload (`minutesToday, goalMinutes, streakDays, acorns,
  /// last7Days[]`); yo'q maydonlar [fallback] dan.
  GoalReachedPayload goalPayload(GamSummary fallback) {
    final p = payload;
    final days = p['last7Days'];
    // Hodisa kuni: payload `dayKey`, bo'lmasa `createdAt` dan.
    final key = p['dayKey'];
    final at = createdAt;
    final dayKey = key is String && DateTime.tryParse(key) != null
        ? key
        : (at == null ? null : gamReadingDayKey(at));
    final base = GoalReachedPayload.fromSummary(fallback, dayKey: dayKey);
    final parsed = days is List
        ? GamStreakDay.listFromJson(days)
        : const <GamStreakDay>[];
    return GoalReachedPayload(
      minutesToday: _int(p['minutesToday'], base.minutesToday),
      goalMinutes: _int(p['goalMinutes'], base.goalMinutes),
      streakDays: _int(p['streakDays'], base.streakDays),
      acorns: _int(p['acorns'], base.acorns),
      last7Days: parsed.isNotEmpty ? parsed : base.last7Days,
    );
  }

  /// `LEVEL_UP` payload → erishilgan daraja. Nom/chegara serverdan,
  /// yo'q bo'lsa [config] dan (raqam bo'yicha).
  GamLevelUpEvent levelUpEvent(GamConfig config, {String lang = 'uz'}) {
    final lv = _map(payload['level']);
    final number = _int(lv['number'], 1);
    GamLevel? known;
    for (final l in config.levels) {
      if (l.index == number) known = l;
    }
    final unlocks = [
      for (final u in _list(payload['unlocks'])) GamLevelUnlock.fromJson(u),
    ];
    final name = lv['name'] == null
        ? null
        : LocalizedText.fromJson(lv['name']).localize(lang);
    final level = GamLevel(
      index: number,
      name: (name == null || name.isEmpty) ? (known?.name ?? '') : name,
      minAcorns: _int(lv['minAcorns'], known?.minAcorns ?? 0),
      code: '${lv['code'] ?? known?.code ?? ''}',
      unlocks: unlocks.isNotEmpty ? unlocks : (known?.unlocks ?? const []),
    );
    String? giftId;
    for (final u in unlocks) {
      if (u.giftId != null) giftId = u.giftId;
    }
    return GamLevelUpEvent(
      level: level,
      acornsTotal: _int(payload['acornsTotal'], level.minAcorns),
      giftId: giftId,
    );
  }

  /// `BADGE_UNLOCKED` payload → nishon (to'liq ro'yxatda topilmasa).
  GamBadge badgeFromPayload() {
    final b = _map(payload['badge']);
    return GamBadge(
      code: '${b['code']}',
      name: LocalizedText.fromJson(b['name']),
      description: LocalizedText.fromJson(b['description']),
      icon: '${b['icon'] ?? 'star'}',
      iconUrl: b['iconUrl'] as String?,
      style: '${b['style']}'.toUpperCase() == 'BLUE'
          ? GamBadgeStyle.blue
          : GamBadgeStyle.gold,
      current: 1,
      target: 1,
      unlockedAt: createdAt ?? DateTime.now(),
      rarityPercent: payload['rarityPercent'] is num
          ? (payload['rarityPercent'] as num).toInt()
          : null,
      rewardAcorns: _int(payload['acorns'], 20),
    );
  }

  String? get badgeCode {
    final c = _map(payload['badge'])['code'];
    return c == null ? null : '$c';
  }
}

/// [GamCelebration.levelUpEvent] natijasi.
@immutable
class GamLevelUpEvent {
  const GamLevelUpEvent({
    required this.level,
    required this.acornsTotal,
    this.giftId,
  });

  final GamLevel level;
  final int acornsTotal;

  /// `unlocks[GIFT_BOX].giftId` — "Sovg'ani ochish" tugmasi uchun.
  final String? giftId;
}

// ───────────────────────────── Do'stlar va taklif ─────────────────────────

/// `GET /me/friends` elementi.
@immutable
class GamFriend {
  const GamFriend({
    required this.userId,
    required this.fullName,
    required this.level,
    required this.streak,
    this.avatarUrl,
    this.since,
  });

  final String userId;
  final String fullName;
  final String? avatarUrl;
  final int level;
  final int streak;
  final DateTime? since;

  factory GamFriend.fromJson(Map<String, dynamic> j) => GamFriend(
    userId: '${j['userId']}',
    fullName: '${j['fullName'] ?? ''}',
    avatarUrl: j['avatarUrl'] as String?,
    level: _int(j['level'], 1),
    streak: _int(j['streak']),
    since: _date(j['since']),
  );
}

enum GamInviteStatus { joined, qualified, rewarded, rejected }

/// `GET /me/invites` elementi.
@immutable
class GamInviteRow {
  const GamInviteRow({
    required this.inviteeName,
    required this.status,
    this.rewardAcorns,
    this.createdAt,
  });

  final String inviteeName;
  final GamInviteStatus status;

  /// `null` — hali berilmagan.
  final int? rewardAcorns;
  final DateTime? createdAt;

  factory GamInviteRow.fromJson(Map<String, dynamic> j) => GamInviteRow(
    inviteeName: '${j['inviteeName'] ?? ''}',
    status: switch ('${j['status']}'.toUpperCase()) {
      'QUALIFIED' => GamInviteStatus.qualified,
      'REWARDED' => GamInviteStatus.rewarded,
      'REJECTED' => GamInviteStatus.rejected,
      _ => GamInviteStatus.joined,
    },
    rewardAcorns: j['rewardAcorns'] is num
        ? (j['rewardAcorns'] as num).toInt()
        : null,
    createdAt: _date(j['createdAt']),
  );
}

/// `POST /invites/redeem` natijasi.
@immutable
class GamInviteRedeemResult {
  const GamInviteRedeemResult({
    required this.inviterName,
    required this.friendshipCreated,
    this.inviterAvatarUrl,
  });

  final String inviterName;
  final String? inviterAvatarUrl;
  final bool friendshipCreated;

  factory GamInviteRedeemResult.fromJson(Map<String, dynamic> j) {
    final inviter = _map(j['inviter']);
    return GamInviteRedeemResult(
      inviterName: '${inviter['fullName'] ?? ''}',
      inviterAvatarUrl: inviter['avatarUrl'] as String?,
      friendshipCreated: j['friendshipCreated'] == true,
    );
  }
}
