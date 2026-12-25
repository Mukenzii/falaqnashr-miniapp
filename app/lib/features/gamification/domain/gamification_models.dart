import 'package:flutter/foundation.dart';

import '../../../core/utils/localized_text.dart';

/// Daraja ochganda beriladigan narsa turi (`levels[].unlocks[].type`).
enum GamUnlockType { avatar, frame, giftBox, badge, feature }

/// V2LevelUp "OCHILDI" ro'yxatidagi bitta qator.
@immutable
class GamLevelUnlock {
  const GamLevelUnlock({required this.type, required this.title, this.giftId});

  final GamUnlockType type;
  final LocalizedText title;

  /// `GIFT_BOX` turida — ochiladigan quti (`LEVEL_UP.payload.unlocks[]`).
  final String? giftId;

  factory GamLevelUnlock.fromJson(Map<String, dynamic> j) => GamLevelUnlock(
    type: switch ('${j['type']}'.toUpperCase()) {
      'AVATAR' => GamUnlockType.avatar,
      'FRAME' || 'PROFILE_FRAME' => GamUnlockType.frame,
      'GIFT_BOX' => GamUnlockType.giftBox,
      'BADGE' => GamUnlockType.badge,
      _ => GamUnlockType.feature,
    },
    title: LocalizedText.fromJson(j['title']),
    giftId: j['giftId'] as String?,
  );
}

/// Daraja (admin'da sozlanadi — docs/v2/ADMIN_PANEL.md, Q1).
@immutable
class GamLevel {
  const GamLevel({
    required this.index,
    required this.name,
    required this.minAcorns,
    this.code = '',
    this.unlocks = const [],
  });

  /// 1 dan boshlanadi ("2-DARAJA").
  final int index;
  final String name;
  final int minAcorns;

  /// `HAVASKOR`, `KITOBXON`… — o'zgarmas kod.
  final String code;

  /// Shu darajaga ko'tarilganda ochiladiganlar (V2LevelUp).
  final List<GamLevelUnlock> unlocks;

  bool get unlocksGiftBox =>
      unlocks.any((u) => u.type == GamUnlockType.giftBox);
}

/// Kunlik maqsad varianti (`app-config.goal.options[]`, V2Goal).
@immutable
class GamGoalOption {
  const GamGoalOption({
    required this.minutes,
    required this.name,
    required this.description,
    this.isDefault = false,
  });

  final int minutes;

  /// "Yengil", "Muntazam"…
  final LocalizedText name;

  /// "~35 sahifa haftasiga"…
  final LocalizedText description;
  final bool isDefault;
}

/// Mobil ilova o'qiydigan gamification sozlamalari (`GET /app-config`
/// ning `gamification` bloki). Hozircha mock — qiymatlar dizayndan.
@immutable
class GamConfig {
  const GamConfig({
    required this.levels,
    required this.goalOptions,
    required this.freezesMax,
    required this.yearlyTargetBooks,
    required this.reviewReward,
    required this.inviteReward,
    this.goalOptionInfos = const [],
    this.goalRewardAcorns = 10,
    this.reminderDefaultTime = '21:00',
    this.modalOrder = defaultModalOrder,
  });

  /// Bir vaqtda bir nechta MODAL bayram bo'lsa — ko'rsatish tartibi
  /// (`app-config.texts.modalOrder`, BACKEND_API §3.10).
  static const List<String> defaultModalOrder = [
    'GOAL_REACHED',
    'BADGE_UNLOCKED',
    'LEVEL_UP',
    'LEADERBOARD_WIN',
  ];

  final List<String> modalOrder;

  /// `GET /app-config` javobidan (gamification bloklari). Yo'q maydonlar
  /// [defaults] dan olinadi. [lang] — `x-lang` (daraja nomi uchun).
  factory GamConfig.fromAppConfig(
    Map<String, dynamic> j, {
    String lang = 'uz',
  }) {
    Map<String, dynamic> m(Object? v) =>
        v is Map ? v.cast<String, dynamic>() : const <String, dynamic>{};
    List<Map<String, dynamic>> l(Object? v) => [
      for (final e in (v is List ? v : const [])) m(e),
    ];
    int? n(Object? v) => v is num ? v.toInt() : null;
    const d = defaults;

    final rules = {
      for (final r in l(m(j['gamification'])['earnRules'])) '${r['code']}': r,
    };
    int? rule(String code) =>
        rules[code]?['isActive'] == false ? 0 : n(rules[code]?['amount']);

    final levels = [
      for (final (i, lv) in l(j['levels']).indexed)
        GamLevel(
          index: n(lv['number']) ?? i + 1,
          name: LocalizedText.fromJson(lv['name']).localize(lang),
          minAcorns: n(lv['minAcorns']) ?? 0,
          code: '${lv['code'] ?? ''}',
          unlocks: [
            for (final u in l(lv['unlocks'])) GamLevelUnlock.fromJson(u),
          ],
        ),
    ]..sort((a, b) => a.index.compareTo(b.index));

    final goal = m(j['goal']);
    final options = l(goal['options'])
      ..sort(
        (a, b) => (n(a['sortOrder']) ?? 0).compareTo(n(b['sortOrder']) ?? 0),
      );
    final infos = [
      for (final o in options)
        if (n(o['minutes']) != null)
          GamGoalOption(
            minutes: n(o['minutes'])!,
            name: LocalizedText.fromJson(o['name']),
            description: LocalizedText.fromJson(o['description']),
            isDefault: o['isDefault'] == true,
          ),
    ];
    final order = m(j['texts'])['modalOrder'];

    return GamConfig(
      levels: levels.isEmpty ? d.levels : levels,
      goalOptions: infos.isEmpty
          ? d.goalOptions
          : [for (final o in infos) o.minutes],
      goalOptionInfos: infos.isEmpty ? d.goalOptionInfos : infos,
      freezesMax: n(m(j['streak'])['freezeMaxStored']) ?? d.freezesMax,
      yearlyTargetBooks:
          n(m(j['yearlyChallenge'])['defaultTargetBooks']) ??
          d.yearlyTargetBooks,
      reviewReward: rule('REVIEW') ?? d.reviewReward,
      inviteReward:
          n(m(j['invites'])['rewardAcorns']) ??
          rule('INVITE') ??
          d.inviteReward,
      goalRewardAcorns: rule('DAILY_GOAL') ?? d.goalRewardAcorns,
      reminderDefaultTime:
          m(goal['reminder'])['defaultTime'] as String? ??
          d.reminderDefaultTime,
      modalOrder: order is List && order.isNotEmpty
          ? [for (final o in order) '$o']
          : d.modalOrder,
    );
  }

  final List<GamLevel> levels;

  /// Kunlik maqsad variantlari (daqiqa).
  final List<int> goalOptions;
  final int freezesMax;
  final int yearlyTargetBooks;
  final int reviewReward;
  final int inviteReward;

  /// [goalOptions] uchun nom va izoh (V2Goal kartochkalari).
  final List<GamGoalOption> goalOptionInfos;

  /// Kunlik maqsad bajarilganda (`DAILY_GOAL`) beriladigan yong'oq.
  final int goalRewardAcorns;

  /// Eslatmaning standart vaqti (`HH:mm`).
  final String reminderDefaultTime;

  /// Server standartlari (seed, BACKEND_API §3.6, gamification-core.md) —
  /// `app-config` yuklanguncha va unda maydon bo'lmasa ishlatiladi.
  static const GamConfig defaults = GamConfig(
    levels: [
      GamLevel(index: 1, name: 'Havaskor', minAcorns: 0, code: 'HAVASKOR'),
      GamLevel(
        index: 2,
        name: 'Kitobxon',
        minAcorns: 300,
        code: 'KITOBXON',
        unlocks: [
          GamLevelUnlock(
            type: GamUnlockType.avatar,
            title: LocalizedText({
              'uz': '2 ta yangi maskot avatari',
              'ru': '2 новых аватара-маскота',
              'en': '2 new mascot avatars',
            }),
          ),
        ],
      ),
      GamLevel(
        index: 3,
        name: 'Bilimdon',
        minAcorns: 1500,
        code: 'BILIMDON',
        unlocks: [
          GamLevelUnlock(
            type: GamUnlockType.frame,
            title: LocalizedText({
              'uz': 'Profil uchun oltin ramka',
              'ru': 'Золотая рамка для профиля',
              'en': 'Gold profile frame',
            }),
          ),
          GamLevelUnlock(
            type: GamUnlockType.avatar,
            title: LocalizedText({
              'uz': '2 ta yangi avatar',
              'ru': '2 новых аватара',
              'en': '2 new avatars',
            }),
          ),
          GamLevelUnlock(
            type: GamUnlockType.giftBox,
            title: LocalizedText({
              'uz': "Yangi sovg'a qutisi tayyor",
              'ru': 'Новый подарок уже ждёт',
              'en': 'A new gift box is ready',
            }),
          ),
        ],
      ),
      GamLevel(
        index: 4,
        name: 'Donishmand',
        minAcorns: 3000,
        code: 'DONISHMAND',
        unlocks: [
          GamLevelUnlock(
            type: GamUnlockType.avatar,
            title: LocalizedText({
              'uz': '2 ta yangi avatar',
              'ru': '2 новых аватара',
              'en': '2 new avatars',
            }),
          ),
          GamLevelUnlock(
            type: GamUnlockType.badge,
            title: LocalizedText({
              'uz': 'Erta kirish nishoni',
              'ru': 'Значок раннего доступа',
              'en': 'Early-access badge',
            }),
          ),
        ],
      ),
      GamLevel(
        index: 5,
        name: 'Alloma',
        minAcorns: 15000,
        code: 'ALLOMA',
        unlocks: [
          GamLevelUnlock(
            type: GamUnlockType.avatar,
            title: LocalizedText({
              'uz': 'Maxsus pozadagi avatar',
              'ru': 'Аватар в особой позе',
              'en': 'Special pose avatar',
            }),
          ),
        ],
      ),
    ],
    goalOptions: [5, 10, 20, 30],
    freezesMax: 2,
    yearlyTargetBooks: 24,
    reviewReward: 15,
    inviteReward: 50,
    goalOptionInfos: [
      GamGoalOption(
        minutes: 5,
        name: LocalizedText({'uz': 'Yengil', 'ru': 'Лёгкий', 'en': 'Easy'}),
        description: LocalizedText({
          'uz': '~35 sahifa haftasiga',
          'ru': '~35 страниц в неделю',
          'en': '~35 pages a week',
        }),
      ),
      GamGoalOption(
        minutes: 10,
        name: LocalizedText({
          'uz': 'Muntazam',
          'ru': 'Регулярный',
          'en': 'Regular',
        }),
        description: LocalizedText({
          'uz': '~70 sahifa haftasiga',
          'ru': '~70 страниц в неделю',
          'en': '~70 pages a week',
        }),
      ),
      GamGoalOption(
        minutes: 20,
        name: LocalizedText({
          'uz': 'Jiddiy',
          'ru': 'Серьёзный',
          'en': 'Serious',
        }),
        description: LocalizedText({
          'uz': '~140 sahifa haftasiga',
          'ru': '~140 страниц в неделю',
          'en': '~140 pages a week',
        }),
        isDefault: true,
      ),
      GamGoalOption(
        minutes: 30,
        name: LocalizedText({
          'uz': 'Ishtiyoqli',
          'ru': 'Увлечённый',
          'en': 'Passionate',
        }),
        description: LocalizedText({
          'uz': '~210 sahifa haftasiga',
          'ru': '~210 страниц в неделю',
          'en': '~210 pages a week',
        }),
      ),
    ],
  );

  GamLevel levelFor(int acorns) {
    var current = levels.first;
    for (final l in levels) {
      if (acorns >= l.minAcorns) current = l;
    }
    return current;
  }

  /// [l] ning ro'yxatdagi o'rni. Raqamlar 1..N ketma-ket bo'lmasligi mumkin
  /// (admin darajani o'chirgan) — shuning uchun raqam bo'yicha emas, o'rin
  /// bo'yicha qidiriladi. Ro'yxatda yo'q bo'lsa — `-1`.
  int _positionOf(GamLevel l) => levels.indexWhere((e) => e.index == l.index);

  /// Keyingi daraja (eng yuqorisida `null`).
  GamLevel? nextLevel(GamLevel l) {
    final i = _positionOf(l);
    if (i >= 0) return i + 1 < levels.length ? levels[i + 1] : null;
    for (final e in levels) {
      if (e.index > l.index) return e;
    }
    return null;
  }

  /// Oldingi daraja (birinchisida `null`).
  GamLevel? previousLevel(GamLevel l) {
    final i = _positionOf(l);
    if (i >= 0) return i > 0 ? levels[i - 1] : null;
    GamLevel? prev;
    for (final e in levels) {
      if (e.index < l.index) prev = e;
    }
    return prev;
  }

  GamGoalOption? goalOptionInfo(int minutes) {
    for (final o in goalOptionInfos) {
      if (o.minutes == minutes) return o;
    }
    return null;
  }
}

/// Seriya kunining holati (`streak.last7Days[].state`).
enum GamDayStatus { done, frozen, missed, today, future }

/// So'nggi 7 o'qish kunidan biri (bugun — oxirida).
@immutable
class GamStreakDay {
  const GamStreakDay({required this.dayKey, required this.status});

  /// `2026-10-12` (Toshkent o'qish kuni).
  final String dayKey;
  final GamDayStatus status;

  /// [listFromJson] yaroqsiz `dayKey` larni tashlab yuboradi; qo'lda
  /// yaratilganlari uchun ham yiqilmasin.
  DateTime get date => DateTime.tryParse(dayKey) ?? DateTime.now();

  /// `last7Days[]` — Map bo'lmagan yoki `dayKey` yo'q/buzuq elementlar
  /// o'tkazib yuboriladi.
  static List<GamStreakDay> listFromJson(Object? raw) => [
    if (raw is List)
      for (final d in raw)
        if (d is Map && DateTime.tryParse('${d['dayKey']}') != null)
          GamStreakDay.fromJson(d.cast<String, dynamic>()),
  ];

  factory GamStreakDay.fromJson(Map<String, dynamic> j) => GamStreakDay(
    dayKey: '${j['dayKey']}',
    status: switch ('${j['state']}'.toUpperCase()) {
      'DONE' => GamDayStatus.done,
      'FROZEN' => GamDayStatus.frozen,
      'MISSED' => GamDayStatus.missed,
      'TODAY' => GamDayStatus.today,
      _ => GamDayStatus.future,
    },
  );
}

/// Foydalanuvchining joriy holati (`GET /me/gamification`).
@immutable
class GamSummary {
  const GamSummary({
    required this.acorns,
    required this.streakDays,
    required this.longestStreak,
    required this.freezes,
    required this.goalMinutes,
    required this.todayMinutes,
    required this.yearBooksDone,
    required this.weekMinutes,
    this.last7Days = const [],
    this.goalRewardAcorns = 10,
    this.booksFinished = 0,
    this.hoursTotal = 0,
    this.badgesUnlocked = 0,
    this.badgesTotal = 0,
    this.giftsReady = 0,
    this.pendingGoalMinutes,
    this.reminderEnabled = true,
    this.reminderTime = '21:00',
    this.levelNumber,
    this.pendingCelebrations = 0,
    this.serverGoalReached,
  });

  final int acorns;
  final int streakDays;
  final int longestStreak;
  final int freezes;
  final int goalMinutes;
  final int todayMinutes;
  final int yearBooksDone;

  /// So'nggi 7 kun (daqiqa), bugungi kun — oxirida.
  final List<int> weekMinutes;

  /// So'nggi 7 o'qish kunining seriya holati (bugun — oxirida).
  final List<GamStreakDay> last7Days;

  /// Maqsad bajarilsa beriladigan yong'oq ("Bajarsangiz +10 yong'oq").
  final int goalRewardAcorns;

  /// Profil: "12 kitob o'qildi", "41 soat jami", "6 nishon".
  final int booksFinished;
  final int hoursTotal;
  final int badgesUnlocked;
  final int badgesTotal;

  /// "1 ta sovg'a ochishga tayyor".
  final int giftsReady;

  /// Ertadan kuchga kiradigan yangi maqsad (`goalSettings.pendingMinutes`).
  final int? pendingGoalMinutes;
  final bool reminderEnabled;

  /// `HH:mm`.
  final String reminderTime;

  /// Server hisoblagan daraja raqami (`level.number`; daraja pasaymaydi —
  /// yong'oqdan hisoblangandan farq qilishi mumkin). `null` — ma'lumot yo'q.
  final int? levelNumber;

  /// Ko'rsatilmagan bayram hodisalari soni (`pendingCelebrations`).
  final int pendingCelebrations;

  /// `today.goalReached` (server). `null` — daqiqalardan hisoblanadi.
  final bool? serverGoalReached;

  double get goalProgress =>
      goalMinutes <= 0 ? 0 : (todayMinutes / goalMinutes).clamp(0.0, 1.0);
  bool get goalReached => serverGoalReached ?? todayMinutes >= goalMinutes;

  /// Maqsadga qolgan daqiqa ("Yana 8 daqiqa qoldi").
  int get remainingMinutes =>
      (goalMinutes - todayMinutes).clamp(0, goalMinutes).toInt();

  /// Sheet'da tanlangan bo'lib turadigan maqsad.
  int get effectiveGoalMinutes => pendingGoalMinutes ?? goalMinutes;

  GamSummary copyWith({
    int? acorns,
    int? goalMinutes,
    int? todayMinutes,
    int? streakDays,
    int? longestStreak,
    int? freezes,
    int? yearBooksDone,
    List<int>? weekMinutes,
    List<GamStreakDay>? last7Days,
    int? booksFinished,
    int? hoursTotal,
    int? badgesUnlocked,
    int? badgesTotal,
    int? giftsReady,
    int? pendingGoalMinutes,
    bool clearPendingGoal = false,
    bool? reminderEnabled,
    String? reminderTime,
    int? pendingCelebrations,
  }) => GamSummary(
    acorns: acorns ?? this.acorns,
    streakDays: streakDays ?? this.streakDays,
    longestStreak: longestStreak ?? this.longestStreak,
    freezes: freezes ?? this.freezes,
    goalMinutes: goalMinutes ?? this.goalMinutes,
    todayMinutes: todayMinutes ?? this.todayMinutes,
    yearBooksDone: yearBooksDone ?? this.yearBooksDone,
    weekMinutes: weekMinutes ?? this.weekMinutes,
    last7Days: last7Days ?? this.last7Days,
    goalRewardAcorns: goalRewardAcorns,
    booksFinished: booksFinished ?? this.booksFinished,
    hoursTotal: hoursTotal ?? this.hoursTotal,
    badgesUnlocked: badgesUnlocked ?? this.badgesUnlocked,
    badgesTotal: badgesTotal ?? this.badgesTotal,
    giftsReady: giftsReady ?? this.giftsReady,
    pendingGoalMinutes: clearPendingGoal
        ? null
        : (pendingGoalMinutes ?? this.pendingGoalMinutes),
    reminderEnabled: reminderEnabled ?? this.reminderEnabled,
    reminderTime: reminderTime ?? this.reminderTime,
    levelNumber: levelNumber,
    pendingCelebrations: pendingCelebrations ?? this.pendingCelebrations,
    // Daqiqa/maqsad qo'lda o'zgarsa — server bayrog'i eskiradi.
    serverGoalReached: todayMinutes == null && goalMinutes == null
        ? serverGoalReached
        : null,
  );

  /// `PUT /me/goal` javobi (`goalSettings` bilan bir xil shakl) bilan
  /// yangilangan nusxa. `minutes` — bugungi amaldagi maqsad.
  GamSummary withGoalSettings(Map<String, dynamic> g) {
    final pending = g['pendingMinutes'];
    final s = copyWith(
      goalMinutes: g['minutes'] is num ? (g['minutes'] as num).toInt() : null,
      pendingGoalMinutes: pending is num ? pending.toInt() : null,
      clearPendingGoal: pending is! num,
      reminderEnabled: g['reminderEnabled'] is bool
          ? g['reminderEnabled'] as bool
          : null,
      reminderTime: g['reminderTime'] is String
          ? g['reminderTime'] as String
          : null,
    );
    return s.goalMinutes == goalMinutes
        ? s._withGoalFlag(serverGoalReached)
        : s;
  }

  GamSummary _withGoalFlag(bool? flag) => GamSummary(
    acorns: acorns,
    streakDays: streakDays,
    longestStreak: longestStreak,
    freezes: freezes,
    goalMinutes: goalMinutes,
    todayMinutes: todayMinutes,
    yearBooksDone: yearBooksDone,
    weekMinutes: weekMinutes,
    last7Days: last7Days,
    goalRewardAcorns: goalRewardAcorns,
    booksFinished: booksFinished,
    hoursTotal: hoursTotal,
    badgesUnlocked: badgesUnlocked,
    badgesTotal: badgesTotal,
    giftsReady: giftsReady,
    pendingGoalMinutes: pendingGoalMinutes,
    reminderEnabled: reminderEnabled,
    reminderTime: reminderTime,
    levelNumber: levelNumber,
    pendingCelebrations: pendingCelebrations,
    serverGoalReached: flag,
  );

  /// `GET /me/gamification` javobidan (docs/v2/BACKEND_API.md §3.2).
  factory GamSummary.fromJson(Map<String, dynamic> j) {
    final today = (j['today'] as Map?)?.cast<String, dynamic>() ?? const {};
    final streak = (j['streak'] as Map?)?.cast<String, dynamic>() ?? const {};
    final totals = (j['totals'] as Map?)?.cast<String, dynamic>() ?? const {};
    final rewards = (j['rewards'] as Map?)?.cast<String, dynamic>() ?? const {};
    final goal =
        (j['goalSettings'] as Map?)?.cast<String, dynamic>() ?? const {};
    final acorns = (j['acorns'] as Map?)?.cast<String, dynamic>() ?? const {};
    final level = (j['level'] as Map?)?.cast<String, dynamic>() ?? const {};
    int i(Object? v, [int d = 0]) => v is num ? v.toInt() : d;
    return GamSummary(
      acorns: i(acorns['total']),
      streakDays: i(streak['current']),
      longestStreak: i(streak['best']),
      freezes: i(streak['freezesAvailable']),
      goalMinutes: i(today['goalMinutes'], 20),
      todayMinutes: i(today['minutes']),
      yearBooksDone: i(j['yearBooksDone']),
      weekMinutes: [
        for (final v in (j['weekMinutes'] as List? ?? const [])) i(v),
      ],
      last7Days: GamStreakDay.listFromJson(streak['last7Days']),
      goalRewardAcorns: i(today['goalRewardAcorns'], 10),
      booksFinished: i(totals['booksFinished']),
      hoursTotal: i(totals['listenedAndReadHours']),
      badgesUnlocked: i(totals['badgesUnlocked']),
      badgesTotal: i(totals['badgesTotal']),
      giftsReady: i(rewards['readyToOpen']),
      pendingGoalMinutes: goal['pendingMinutes'] is num
          ? (goal['pendingMinutes'] as num).toInt()
          : null,
      reminderEnabled: goal['reminderEnabled'] != false,
      reminderTime: '${goal['reminderTime'] ?? '21:00'}',
      levelNumber: level['number'] is num
          ? (level['number'] as num).toInt()
          : null,
      pendingCelebrations: i(j['pendingCelebrations']),
      serverGoalReached: today['goalReached'] is bool
          ? today['goalReached'] as bool
          : null,
    );
  }

  /// Ma'lumot hali yuklanmagan / mehmon holati: 0 yong'oq, standart maqsad.
  static const GamSummary empty = GamSummary(
    acorns: 0,
    streakDays: 0,
    longestStreak: 0,
    freezes: 0,
    goalMinutes: 20,
    todayMinutes: 0,
    yearBooksDone: 0,
    weekMinutes: [],
  );
}
