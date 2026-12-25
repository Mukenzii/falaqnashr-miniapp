/// Faollik sessiyalari (BACKEND_API §4.2) — so'rov/javob modellari.
///
/// Shakllar staging Swagger (2026-10-30) bo'yicha: `CreateActivitySessionDto`,
/// `HeartbeatDto`, `EndActivitySessionDto`, `ActivityBatchDto`. Server
/// `forbidNonWhitelisted` — `toJson` faqat shu DTO maydonlarini yuboradi.
library;

int? _int(dynamic v) => v is num ? v.toInt() : int.tryParse('${v ?? ''}');

String _iso(DateTime t) => t.toUtc().toIso8601String();

/// `ActivityPositionDto`: `{ percent? (0–100), chapterIndex? (≥0), printPage? (≥1) }`.
class ActivityPosition {
  const ActivityPosition({this.percent, this.chapterIndex, this.printPage});

  final double? percent;
  final int? chapterIndex;
  final int? printPage;

  Map<String, dynamic> toJson() => {
    if (percent != null)
      'percent': (percent!.clamp(0, 100) * 100).roundToDouble() / 100,
    if (chapterIndex != null && chapterIndex! >= 0) 'chapterIndex': chapterIndex,
    if (printPage != null && printPage! >= 1) 'printPage': printPage,
  };
}

/// Bitta heartbeat (`HeartbeatDto`). E-kitob: [pageTurns] (to'liq ISO vaqt,
/// `interval` ichida, ≤ 200). Audio: [playingSeconds] (shu oraliqda haqiqatan
/// ijro etilgan), [positionSeconds] (bob ichida), [playbackRate].
class ActivityHeartbeat {
  ActivityHeartbeat({
    required this.seq,
    required this.sentAt,
    required this.from,
    required this.to,
    required this.isAudio,
    required this.position,
    this.pageTurns = const [],
    this.playingSeconds = 0,
    this.positionSeconds,
    this.playbackRate,
    this.foreground = true,
  });

  int seq;
  final DateTime sentAt;
  final DateTime from;
  final DateTime to;
  final bool isAudio;
  final ActivityPosition position;
  final List<DateTime> pageTurns;
  final int playingSeconds;
  final int? positionSeconds;
  final double? playbackRate;
  final bool foreground;

  Map<String, dynamic> toJson() {
    final pos = position.toJson();
    return {
      'seq': seq,
      'sentAt': _iso(sentAt),
      'interval': {'from': _iso(from), 'to': _iso(to)},
      if (!isAudio)
        'ebook': {
          ...pos,
          'pageTurns': [
            for (final t in pageTurns.take(200)) _iso(t),
          ],
        },
      if (isAudio)
        'audio': {
          ...pos,
          'playingSeconds': playingSeconds < 0 ? 0 : playingSeconds,
          if (positionSeconds != null && positionSeconds! >= 0)
            'positionSeconds': positionSeconds,
          if (playbackRate != null)
            'playbackRate': playbackRate!.clamp(0.5, 4.0),
        },
      'app': {'foreground': foreground, 'screenOn': true},
    };
  }
}

/// Javobdagi `today`: `{ dayKey, minutes, pages, goalMinutes?, goalReached,
/// remainingMinutes? }`.
class ActivityToday {
  const ActivityToday({
    this.minutes = 0,
    this.pages = 0,
    this.goalMinutes,
    this.goalReached = false,
    this.remainingMinutes,
  });

  final int minutes;
  final int pages;
  final int? goalMinutes;
  final bool goalReached;
  final int? remainingMinutes;

  static ActivityToday? tryParse(dynamic json) {
    if (json is! Map) return null;
    return ActivityToday(
      minutes: _int(json['minutes']) ?? 0,
      pages: _int(json['pages']) ?? 0,
      goalMinutes: _int(json['goalMinutes']),
      goalReached: json['goalReached'] == true,
      remainingMinutes: _int(json['remainingMinutes']),
    );
  }
}

/// Heartbeat yoki `end` javobi (umumiy qismlar).
///
/// heartbeat: `{ acceptedSeconds, today, session{minutes,pages,acornsEarned},
/// streak{current}, acornsEarned, acornsTotal, celebrations[] }`;
/// end: `{ summary{minutes,pages,acornsEarned,seconds}, today, streak,
/// celebrations[] }`.
class ActivityResult {
  const ActivityResult({
    this.acceptedSeconds = 0,
    this.today,
    this.sessionMinutes,
    this.sessionPages,
    this.sessionAcorns,
    this.streak,
    this.acornsTotal,
    this.celebrations = const [],
  });

  final int acceptedSeconds;
  final ActivityToday? today;
  final int? sessionMinutes;
  final int? sessionPages;
  final int? sessionAcorns;
  final int? streak;
  final int? acornsTotal;

  /// Xom `CelebrationDto` lar (`{id, type, display, payload, priority,
  /// createdAt}`) — gamifikatsiya qatlami o'zi o'qiydi.
  final List<Map<String, dynamic>> celebrations;

  factory ActivityResult.fromJson(Map<String, dynamic> json) {
    final session = json['session'] is Map
        ? json['session'] as Map
        : (json['summary'] is Map ? json['summary'] as Map : const {});
    final streak = json['streak'];
    final cel = json['celebrations'];
    return ActivityResult(
      acceptedSeconds: _int(json['acceptedSeconds']) ?? 0,
      today: ActivityToday.tryParse(json['today']),
      sessionMinutes: _int(session['minutes']),
      sessionPages: _int(session['pages']),
      sessionAcorns: _int(session['acornsEarned']),
      streak: streak is Map ? _int(streak['current']) : null,
      acornsTotal: _int(json['acornsTotal']),
      celebrations: cel is List
          ? cel
                .whereType<Map>()
                .map((m) => m.map((k, v) => MapEntry(k.toString(), v)))
                .toList()
          : const [],
    );
  }
}

/// `POST /activity/sessions/batch` natijasidagi bitta element.
class BatchSessionResult {
  const BatchSessionResult({
    required this.clientSessionId,
    required this.status,
    this.acceptedSeconds = 0,
    this.reason,
  });

  final String clientSessionId;

  /// `ACCEPTED | PARTIAL | DUPLICATE | REJECTED | RETRY`.
  final String status;
  final int acceptedSeconds;
  final String? reason;

  /// `RETRY` dan boshqasi — navbatdan o'chiriladi (REJECTED ham: server uni
  /// hech qachon qabul qilmaydi, `reason` — mashina kodi).
  bool get isFinal => status != 'RETRY';

  static BatchSessionResult? tryParse(dynamic json) {
    if (json is! Map) return null;
    final id = json['clientSessionId'];
    if (id is! String) return null;
    return BatchSessionResult(
      clientSessionId: id,
      status: json['status']?.toString() ?? 'RETRY',
      acceptedSeconds: _int(json['acceptedSeconds']) ?? 0,
      reason: json['reason']?.toString(),
    );
  }
}
