import 'dart:async';

import 'package:falaq_nashr/features/gamification/data/gamification_remote_data_source.dart';
import 'package:falaq_nashr/features/gamification/data/gamification_repository.dart';
import 'package:falaq_nashr/features/gamification/domain/gamification_feed.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

// Javob namunalari — jonli stagingdan (2026-10-30, yangi foydalanuvchi).
const _summary = {
  'acorns': {'total': 0},
  'level': {
    'number': 1,
    'code': 'HAVASKOR',
    'name': {'uz': 'Havaskor'},
    'minAcorns': 0,
    'nextLevel': {
      'number': 2,
      'code': 'KITOBXON',
      'name': {'uz': 'Kitobxon'},
      'minAcorns': 300,
    },
    'acornsToNext': 300,
    'progress': 0,
  },
  'today': {
    'dayKey': '2026-10-30',
    'minutes': 0,
    'goalMinutes': 20,
    'goalReached': false,
    'remainingMinutes': 20,
    'goalRewardAcorns': 10,
    'progress': 0,
  },
  'streak': {
    'current': 0,
    'best': 0,
    'freezesAvailable': 0,
    'freezesMax': 2,
    'last7Days': [
      {'dayKey': '2026-10-29', 'weekday': 'Pa', 'state': 'MISSED'},
      {'dayKey': '2026-10-30', 'weekday': 'Ju', 'state': 'TODAY'},
    ],
  },
  'totals': {
    'booksFinished': 0,
    'listenedAndReadHours': 0,
    'badgesUnlocked': 0,
    'badgesTotal': 12,
  },
  'rewards': {'readyToOpen': 0, 'nextReward': null},
  'goalSettings': {
    'minutes': 20,
    'pendingMinutes': null,
    'pendingFrom': null,
    'reminderEnabled': true,
    'reminderTime': '21:00',
  },
  'pendingCelebrations': 2,
};

class _FakeSource implements GamificationRemoteDataSource {
  int statsCalls = 0;
  Map<String, dynamic>? lastGoal;

  /// Berilsa — `getStats` shu tugaguncha kutadi (yo'ldagi so'rov).
  Completer<void>? statsGate;

  /// Berilsa — `getSummary` shu tugaguncha kutadi; [summaryFails] — xato.
  Completer<void>? summaryGate;
  bool summaryFails = false;

  @override
  Future<Map<String, dynamic>> getSummary() async {
    await summaryGate?.future;
    if (summaryFails) throw Exception('tarmoq');
    return {..._summary};
  }

  @override
  Future<Map<String, dynamic>> putGoal({
    required int minutes,
    required bool reminderEnabled,
    required String reminderTime,
  }) async {
    lastGoal = {
      'minutes': minutes,
      'reminderEnabled': reminderEnabled,
      'reminderTime': reminderTime,
    };
    return {
      'minutes': 20,
      'pendingMinutes': minutes == 20 ? null : minutes,
      'pendingFrom': minutes == 20 ? null : '2026-10-31',
      'reminderEnabled': reminderEnabled,
      'reminderTime': reminderTime,
    };
  }

  @override
  Future<Map<String, dynamic>> getStats(String period) async {
    statsCalls++;
    await statsGate?.future;
    return {
      'period': period,
      'goalMinutes': 20,
      'totals': {'minutes': 0, 'pages': 0, 'booksFinished': 0},
      'buckets': [
        {
          'key': '2025-11',
          'label': '11',
          'avgMinutesPerDay': 7,
          'goalMet': false,
        },
      ],
    };
  }

  @override
  Future<Map<String, dynamic>> getAppConfig() async => const {};

  int prizesCalls = 0;

  @override
  Future<Map<String, dynamic>> getPrizes({
    required String period,
    required String scope,
  }) async {
    prizesCalls++;
    return {
      'period': period,
      'scope': scope,
      'title': {'uz': 'Sovrinlar'},
      'tiers': const [],
      'rules': const [],
    };
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  group('Repository (soxta manba)', () {
    final repo = GamificationRepository.instance;
    late _FakeSource src;

    setUp(() {
      SharedPreferences.setMockInitialValues({});
      src = _FakeSource();
      repo.debugOverride(dataSource: src, authed: true);
      repo.clear();
    });

    tearDown(() => repo.debugOverride());

    test('loadSummary, setGoal uchala maydon bilan, stats keshi', () async {
      await repo.loadSummary();
      expect(repo.currentSummary.badgesTotal, 12);

      await repo.setGoal(30);
      expect(src.lastGoal, {
        'minutes': 30,
        'reminderEnabled': true,
        'reminderTime': '21:00',
      });
      expect(repo.currentSummary.pendingGoalMinutes, 30);

      final a = await repo.fetchStats(GamStatsPeriod.year);
      await repo.fetchStats(GamStatsPeriod.year);
      expect(src.statsCalls, 1);
      expect(a.buckets.single.minutes, 7); // avgMinutesPerDay
    });

    test("Birinchi xulosa kutilayotganda skelet belgisi yoniq", () async {
      final gate = Completer<void>();
      src.summaryGate = gate;
      final f = repo.loadSummary();
      expect(repo.awaitingFirstSummary.value, isTrue);
      gate.complete();
      await f;
      expect(repo.awaitingFirstSummary.value, isFalse);

      // Ma'lumot bor — keyingi yangilashda skelet qaytmaydi.
      src.summaryGate = Completer<void>();
      final g = repo.loadSummary();
      expect(repo.awaitingFirstSummary.value, isFalse);
      src.summaryGate!.complete();
      await g;
    });

    test("Birinchi xulosa xato bo'lsa skelet abadiy qolmaydi", () async {
      src.summaryFails = true;
      await repo.loadSummary();
      expect(repo.awaitingFirstSummary.value, isFalse);
      expect(repo.loaded.value, isFalse);
    });

    test("Kesh tozalangach yo'ldagi eski javob keshga yozilmaydi", () async {
      src.statsGate = Completer<void>();
      final stale = repo.fetchStats(GamStatsPeriod.week);
      repo.clear(); // masalan chiqish / refresh
      src.statsGate!.complete();
      await stale;
      src.statsGate = null;
      await repo.fetchStats(GamStatsPeriod.week);
      expect(src.statsCalls, 2);
    });

    test("Mehmon: so'rov yuborilmaydi, GamAuthRequired", () async {
      repo.debugOverride(dataSource: src, authed: false);
      await expectLater(
        repo.fetchStats(GamStatsPeriod.week),
        throwsA(isA<GamAuthRequired>()),
      );
      await expectLater(
        repo.fetchPrizePair(withYear: true),
        throwsA(isA<GamAuthRequired>()),
      );
      expect(src.statsCalls, 0);
      expect(src.prizesCalls, 0);
    });

    test('Sovrinlar: bitta juft, parallel chaqiruvlar birlashadi', () async {
      final a = repo.fetchPrizePair(withYear: true);
      final b = repo.fetchPrizePair(withYear: true);
      final r = await a;
      await b;
      expect(src.prizesCalls, 2); // oylik + yillik, bir martadan
      expect(r.year?.period, LbPeriod.year);
      // Keshdan sinxron — qayta ochilganda so'rov yo'q.
      await repo.fetchPrizePair(withYear: true);
      expect(src.prizesCalls, 2);
    });

    test("Sovrinlar: oylik jadval oldindan keshda (reyting banneri) — juft "
        'baribir yuklanadi', () async {
      await repo.fetchPrizes(LbPeriod.month);
      final r = await repo.fetchPrizePair(withYear: true);
      expect(r.month.period, LbPeriod.month);
      expect(r.year?.period, LbPeriod.year);
      expect(src.prizesCalls, 2);
    });

    test(
      "refresh: shaxsiy kesh tozalanadi, sovrinlar jadvali qoladi",
      () async {
        await repo.fetchStats(GamStatsPeriod.week);
        await repo.fetchPrizePair(withYear: false);
        await repo.refresh();
        await repo.fetchStats(GamStatsPeriod.week);
        await repo.fetchPrizePair(withYear: false);
        expect(src.statsCalls, 2);
        expect(src.prizesCalls, 1);
        // Chiqish — hammasi tozalanadi.
        repo.clear();
        await repo.fetchPrizePair(withYear: false);
        expect(src.prizesCalls, 2);
      },
    );
  });
}
