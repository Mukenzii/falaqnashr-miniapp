import 'package:flutter/foundation.dart';

/// Joriy o'qish kuni (server `dayKey`): Toshkent vaqti (UTC+5) bo'yicha,
/// kun 03:00 da almashadi (BACKEND_API §3.4). Qurilma soati/zonasi boshqa
/// bo'lsa ham kalendar server bilan bir kunni "bugun" deb ko'rsatadi.
/// [serverDayKey] (`streak.last7Days.last.dayKey`) berilsa — o'sha.
DateTime gamReadingToday({String? serverDayKey, DateTime? now}) {
  final parsed = serverDayKey == null ? null : DateTime.tryParse(serverDayKey);
  if (parsed != null) return DateTime(parsed.year, parsed.month, parsed.day);
  final t = (now ?? DateTime.now()).toUtc().add(const Duration(hours: 5 - 3));
  return DateTime(t.year, t.month, t.day);
}

/// Kalendar kuni holati (`days[].status`).
enum GamCalDayStatus {
  /// `GOAL_MET` — kunlik maqsad bajarildi.
  goalMet,

  /// `FREEZE` — muzlatgich ishlatildi (seriya saqlandi).
  freeze,

  /// `READ` — o'qildi, lekin maqsad bajarilmadi.
  read,

  /// `MISSED` — o'qilmadi.
  missed;

  static GamCalDayStatus parse(Object? v) => switch ('$v') {
    'GOAL_MET' => goalMet,
    'FREEZE' => freeze,
    'READ' => read,
    _ => missed,
  };

  /// Seriyani davom ettiradigan kun.
  bool get keepsStreak => this == goalMet || this == freeze;
}

@immutable
class GamCalDay {
  const GamCalDay({
    required this.date,
    required this.status,
    required this.minutes,
  });

  factory GamCalDay.fromJson(Map<String, dynamic> j) => GamCalDay(
    date: DateTime.parse('${j['date']}'),
    status: GamCalDayStatus.parse(j['status']),
    minutes: (j['minutes'] as num?)?.toInt() ?? 0,
  );

  final DateTime date;
  final GamCalDayStatus status;
  final int minutes;
}

/// `GET /me/streak/calendar?month=YYYY-MM`.
@immutable
class GamStreakCalendar {
  const GamStreakCalendar({
    required this.year,
    required this.month,
    required this.days,
    required this.current,
    required this.longest,
    required this.totalReadDays,
    required this.freezes,
    this.firstMonth,
  });

  factory GamStreakCalendar.fromJson(Map<String, dynamic> j) {
    final m = '${j['month']}'.split('-');
    DateTime? first;
    final f = j['firstMonth'];
    if (f is String && f.contains('-')) {
      final p = f.split('-');
      first = DateTime(int.parse(p[0]), int.parse(p[1]));
    }
    int i(Object? v) => (v as num?)?.toInt() ?? 0;
    return GamStreakCalendar(
      year: int.parse(m[0]),
      month: int.parse(m[1]),
      days: [
        for (final d in (j['days'] as List? ?? const []))
          GamCalDay.fromJson((d as Map).cast<String, dynamic>()),
      ],
      current: i(j['current']),
      longest: i(j['longest']),
      totalReadDays: i(j['totalReadDays']),
      freezes: i(j['freezes']),
      firstMonth: first,
    );
  }

  final int year;
  final int month;

  /// Faqat o'tgan kunlar va bugun (kelajak kunlari yo'q).
  final List<GamCalDay> days;
  final int current;
  final int longest;
  final int totalReadDays;
  final int freezes;

  /// Ma'lumot boshlangan oy (undan oldinga o'tib bo'lmaydi).
  final DateTime? firstMonth;

  GamCalDay? dayOf(int day) {
    for (final d in days) {
      if (d.date.day == day) return d;
    }
    return null;
  }

  int count(GamCalDayStatus s) => days.where((d) => d.status == s).length;
}

/// `GET /me/streak/history` elementi.
@immutable
class GamStreakRun {
  const GamStreakRun({
    required this.start,
    required this.end,
    required this.days,
    required this.isLongest,
  });

  factory GamStreakRun.fromJson(Map<String, dynamic> j) => GamStreakRun(
    start: DateTime.parse('${j['startDate']}'),
    end: DateTime.parse('${j['endDate']}'),
    days: (j['days'] as num?)?.toInt() ?? 0,
    isLongest: j['isLongest'] == true,
  );

  final DateTime start;
  final DateTime end;
  final int days;
  final bool isLongest;
}
