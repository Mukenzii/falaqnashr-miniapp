import 'package:falaq_nashr/features/gamification/domain/gamification_feed.dart';
import 'package:falaq_nashr/features/gamification/domain/gamification_models.dart';
import 'package:falaq_nashr/features/gamification/domain/streak_calendar.dart';
import 'package:flutter_test/flutter_test.dart';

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

void main() {
  test('GamSummary — /me/gamification (jonli shakl)', () {
    final s = GamSummary.fromJson(_summary);
    expect(s.acorns, 0);
    expect(s.levelNumber, 1);
    expect(s.goalMinutes, 20);
    expect(s.goalReached, isFalse);
    expect(s.badgesTotal, 12);
    expect(s.pendingCelebrations, 2);
    expect(s.last7Days.last.status, GamDayStatus.today);
    expect(s.reminderTime, '21:00');

    final pending = s.withGoalSettings({
      'minutes': 20,
      'pendingMinutes': 30,
      'reminderEnabled': false,
      'reminderTime': '20:30',
    });
    expect(pending.effectiveGoalMinutes, 30);
    expect(pending.goalMinutes, 20);
    expect(pending.reminderEnabled, isFalse);
    final cancelled = pending.withGoalSettings({
      'minutes': 20,
      'pendingMinutes': null,
      'reminderEnabled': true,
      'reminderTime': '21:00',
    });
    expect(cancelled.pendingGoalMinutes, isNull);
  });

  test('GamConfig.fromAppConfig — earnRules massiv, goal, levels', () {
    final c = GamConfig.fromAppConfig({
      'gamification': {
        'earnRules': [
          {'code': 'DAILY_GOAL', 'amount': 12, 'isActive': true},
          {'code': 'REVIEW', 'amount': 15, 'isActive': true},
        ],
      },
      'goal': {
        'options': [
          {
            'minutes': 30,
            'name': {'uz': 'Ishtiyoqli'},
            'sortOrder': 2,
          },
          {
            'minutes': 5,
            'name': {'uz': 'Yengil'},
            'sortOrder': 1,
            'isDefault': true,
          },
        ],
        'reminder': {'defaultTime': '20:00'},
      },
      'streak': {'freezeMaxStored': 3},
      'levels': [
        {
          'number': 2,
          'code': 'KITOBXON',
          'name': {'uz': 'Kitobxon'},
          'minAcorns': 300,
          'unlocks': [],
        },
        {
          'number': 1,
          'code': 'HAVASKOR',
          'name': {'uz': 'Havaskor'},
          'minAcorns': 0,
          'unlocks': [],
        },
      ],
      'invites': {'rewardAcorns': 50},
      'yearlyChallenge': {'defaultTargetBooks': 24},
      'texts': null,
    });
    expect(c.goalOptions, [5, 30]);
    expect(c.goalRewardAcorns, 12);
    expect(c.reviewReward, 15);
    expect(c.freezesMax, 3);
    expect(c.reminderDefaultTime, '20:00');
    expect(c.levels.map((l) => l.name), ['Havaskor', 'Kitobxon']);
    expect(c.levelFor(350).index, 2);
    expect(c.modalOrder, GamConfig.defaultModalOrder);
  });

  test('Reyting — me.rank null, sovrin topN (rankFrom null)', () {
    final lb = GamLeaderboard.fromJson({
      'scope': 'friends',
      'period': 'week',
      'remainingDays': 3,
      'participants': 0,
      'prizeBanner': {
        'eyebrow': null,
        'text': {'uz': "Hafta g'olibiga «Do'stlar chempioni» nishoni"},
        'prizesUrl': '/leaderboards/prizes?scope=friends&period=week',
      },
      'items': [],
      'me': {'rank': null, 'points': 0, 'nextTarget': null},
    });
    expect(lb.meRank, isNull);
    expect(lb.prizeBanner?.hasPrizes, isTrue);

    final t = PrizeTier.fromJson({
      'rankFrom': null,
      'rankTo': null,
      'topN': 100,
      'kind': 'BADGE',
      'title': {'uz': 'Maxsus «Alloma 2026» nishoni va ramka'},
      'subtitle': null,
    });
    expect(t.rankLabel, 'Top 100');
  });

  test('Kalendar, statistika (yil), wrapped (yopiq), sovg\'alar qoidalari', () {
    final cal = GamStreakCalendar.fromJson({
      'month': '2026-10',
      'firstMonth': '2026-10',
      'current': 0,
      'longest': 0,
      'totalReadDays': 0,
      'freezes': 0,
      'days': [],
    });
    expect(cal.firstMonth, DateTime(2026, 10));

    final w = GamWrapped.fromJson({
      'year': 2026,
      'available': false,
      'availableFrom': '2026-12-20',
      'reason': 'WINDOW',
    });
    expect(w.available, isFalse);
    expect(w.availableFrom, DateTime(2026, 12, 20));

    final r = GamRewardsOverview.fromJson({
      'acornsTotal': 0,
      'readyGifts': [],
      'road': [
        {
          'rewardId': 'road-300',
          'atAcorns': 300,
          'title': {'uz': 'X'},
          'status': 'NEXT',
          'progress': 0,
        },
      ],
      'streakRewards': [],
      'inventory': [],
      'rules': [
        {'uz': "Yong'oq hech qachon sarflanmaydi"},
      ],
    });
    expect(r.next?.rewardId, 'road-300');
    expect(r.rules.single.localize('uz'), startsWith("Yong'oq"));
  });

  test('Celebration — LEVEL_UP payload → daraja + sovg\'a qutisi', () {
    final c = GamCelebration.fromJson({
      'id': 'c-91',
      'type': 'LEVEL_UP',
      'display': 'MODAL',
      'priority': 3,
      'createdAt': '2026-10-30T07:00:00.000Z',
      'payload': {
        'level': {
          'number': 3,
          'name': {'uz': 'Bilimdon'},
        },
        'acornsTotal': 1500,
        'unlocks': [
          {
            'type': 'FRAME',
            'title': {'uz': 'Profil uchun oltin ramka'},
          },
          {
            'type': 'GIFT_BOX',
            'giftId': 'g-77',
            'title': {'uz': 'Quti'},
          },
        ],
      },
    });
    final e = c.levelUpEvent(GamConfig.defaults);
    expect(e.level.index, 3);
    expect(e.level.name, 'Bilimdon');
    expect(e.level.minAcorns, 1500); // config'dan
    expect(e.giftId, 'g-77');
    expect(e.acornsTotal, 1500);
  });

  test(
    'last7Days — buzuq/yo\'q dayKey va Map bo\'lmagan elementlar tashlanadi',
    () {
      final s = GamSummary.fromJson({
        'streak': {
          'last7Days': [
            {'dayKey': '2026-10-30', 'state': 'DONE'},
            {'state': 'MISSED'},
            {'dayKey': 'kecha', 'state': 'MISSED'},
            'x',
            null,
            {'dayKey': '2026-10-31', 'state': 'TODAY'},
          ],
        },
      });
      expect(s.last7Days.map((d) => d.dayKey), ['2026-10-30', '2026-10-31']);
      expect(
        const GamStreakDay(dayKey: '', status: GamDayStatus.missed).date,
        isA<DateTime>(),
      );
    },
  );

  test('GOAL_REACHED — faqat hodisa kuni belgilanadi (createdAt, 03:00)', () {
    final summary = GamSummary.fromJson({
      'today': {'dayKey': '2026-10-31', 'minutes': 0, 'goalMinutes': 5},
      'streak': {
        'last7Days': [
          {'dayKey': '2026-10-30', 'state': 'MISSED'},
          {'dayKey': '2026-10-31', 'state': 'TODAY'},
        ],
      },
    });
    // 30-oktabr 23:50 (Toshkent) — kechagi o'qish kuni, yarim tundan keyin
    // sinxronlangan.
    final c = GamCelebration.fromJson({
      'id': 'g1',
      'type': 'GOAL_REACHED',
      'payload': {'acorns': 10, 'streakDays': 1},
      'createdAt': '2026-10-30T18:50:00.000Z',
    });
    final days = c.goalPayload(summary).last7Days;
    expect(days[0].status, GamDayStatus.done);
    expect(days[1].status, GamDayStatus.today);
    // 01:30 Toshkent ham hali kechagi kun (03:00 gacha).
    expect(gamReadingDayKey(DateTime.utc(2026, 10, 30, 20, 30)), '2026-10-30');
    expect(gamReadingDayKey(DateTime.utc(2026, 10, 30, 22, 0)), '2026-10-31');
    // Kun ma'lum emas — bugun (eski xulq).
    final fallback = GoalReachedPayload.fromSummary(summary).last7Days;
    expect(fallback[1].status, GamDayStatus.done);
    expect(fallback[0].status, GamDayStatus.missed);
  });

  test(
    'Keyingi/oldingi daraja — raqamlar ketma-ket bo\'lmasa ham o\'rin bo\'yicha',
    () {
      final c = GamConfig.fromAppConfig({
        'levels': [
          {
            'number': 1,
            'minAcorns': 0,
            'name': {'uz': 'A'},
          },
          {
            'number': 3,
            'minAcorns': 500,
            'name': {'uz': 'C'},
          },
          {
            'number': 7,
            'minAcorns': 900,
            'name': {'uz': 'G'},
          },
        ],
      });
      final l3 = c.levels[1];
      expect(c.nextLevel(l3)?.index, 7);
      expect(c.previousLevel(l3)?.index, 1);
      expect(c.nextLevel(c.levels.last), isNull);
      expect(c.previousLevel(c.levels.first), isNull);
    },
  );
}
