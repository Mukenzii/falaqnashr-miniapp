import '../../library/presentation/progress_reporter.dart';
import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/widgets.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/storage/auth_hive_service.dart';
import '../../../core/widgets/connectivity_status_bar.dart';
import '../../../injection_container.dart';
import '../../app_config/domain/app_config_service.dart';
import '../data/activity_models.dart';
import '../data/activity_offline_queue.dart';
import '../data/activity_remote_datasource.dart';
import 'activity_hooks.dart';

/// Bitta o'qish/tinglash faollik sessiyasi (BACKEND_API §4.1–§4.6).
///
/// Oqim: [start] → har [heartbeatInterval] da heartbeat (faqat hisoblanadigan
/// narsa bo'lsa) → [end]. Hamma hisob-kitob serverda: ilova faqat xom
/// faktlarni yuboradi — e-kitobda sahifa varaqlangan vaqtlar (`pageTurns`),
/// audioda haqiqatan ijro etilgan soniyalar (`playingSeconds`).
///
/// Oflayn: `start` tarmoq tufayli o'xshamasa (yoki sessiya o'rtasida tarmoq
/// uzilsa) qolgan heartbeat'lar [ActivityOfflineQueue] ga yoziladi va `end`
/// bilan birga `POST /activity/sessions/batch` orqali yuboriladi.
///
/// E-kitob sessiyasi — reader sahifasiga, audio sessiyasi — pleyerga bog'liq
/// (`AudioActivityTracker`).
class ActivitySession {
  ActivitySession({required this.bookId, required this.format})
    : clientSessionId = _newClientId(),
      startedAt = DateTime.now() {
    _intervalFrom = startedAt;
  }

  final String bookId;

  /// `EBOOK` | `AUDIO`.
  final String format;
  String clientSessionId;
  DateTime startedAt;

  bool get isAudio => format == 'AUDIO';

  // ── Umumiy ────────────────────────────────────────────────────────────

  static ActivityRemoteDataSource? _remoteCache;
  static ActivityOfflineQueue? _queueCache;

  static ActivityRemoteDataSource get _remote =>
      _remoteCache ??= ActivityRemoteDataSource(sl<DioClient>());

  static ActivityOfflineQueue get queue =>
      _queueCache ??= ActivityOfflineQueue(_remote);

  /// Xotirada davom etayotgan sessiyalar — navbat yuborilganda ular
  /// o'tkazib yuboriladi (oxirgi holati hali yozilmagan).
  static final Set<String> _live = {};

  /// Heartbeat oralig'i: `app-config.gamification.antiCheat.heartbeatIntervalSec`
  /// (staging: 60), bo'lmasa 60 s. 20 s dan kam bo'lmaydi (server rate-limit).
  static Duration get heartbeatInterval {
    final sec = _antiCheat('heartbeatIntervalSec');
    return Duration(seconds: (sec ?? 60).clamp(20, 600));
  }

  /// E-kitob: oxirgi varaqlashdan keyin shuncha vaqt "faol" hisoblanadi
  /// (`ebookPageTurnWindowSec`, standart 180).
  static Duration get pageTurnWindow => Duration(
    seconds: (_antiCheat('ebookPageTurnWindowSec') ?? 180).clamp(30, 900),
  );

  static int? _antiCheat(String key) {
    try {
      final g = AppConfigService.current.section('gamification');
      final a = g?['antiCheat'];
      final v = a is Map ? a[key] : null;
      return v is num ? v.toInt() : null;
    } catch (_) {
      return null;
    }
  }

  static bool get _authed =>
      sl.isRegistered<AuthHiveService>() &&
      (sl<AuthHiveService>().getAccessToken()?.isNotEmpty ?? false);

  static String _newClientId() {
    final r = math.Random();
    final a = r.nextInt(0x100000000).toRadixString(16).padLeft(8, '0');
    final b = r.nextInt(0x100000000).toRadixString(16).padLeft(8, '0');
    return 'm${DateTime.now().microsecondsSinceEpoch}-$a$b';
  }

  /// Oflayn navbatni yuboradi (sessiya boshida, internet qaytganda va ilova
  /// fondan qaytganda). Bir vaqtda faqat bitta yuborish (single-flight);
  /// mehmon (token yo'q) — hech narsa.
  static Future<void> flushQueue() async {
    if (!_authed) return;
    await _flushOnce();
  }

  static Future<bool>? _flushInFlight;

  static Future<bool> _flushOnce() =>
      _flushInFlight ??= _doFlush().whenComplete(() => _flushInFlight = null);

  /// Yuborilgan bo'lsa (navbat qisqargan) — `true`.
  static Future<bool> _doFlush() async {
    try {
      final before = await queue.length;
      if (before == 0) return false;
      final cel = await queue.flush(skip: Set.of(_live));
      if (cel.isNotEmpty) ActivityHooks.emitCelebrations(cel);
      return await queue.length < before;
    } catch (e) {
      debugPrint('[activity] queue flush failed: $e');
      return false;
    }
  }

  static bool _autoFlushInstalled = false;

  /// Navbatni sessiya boshlanishini kutmasdan yuborish: internet qaytganda
  /// ([ConnectivityStatusBar.online] — NetworkInfo orqali soxta `none`
  /// filtrlangan manba) va ilova fondan qaytganda. Bir marta o'rnatiladi
  /// (MainShell — kirgan foydalanuvchi zonasi); o'rnatilganda ham bir marta
  /// yuboradi (sovuq start).
  static void installAutoFlush() {
    if (_autoFlushInstalled) return;
    _autoFlushInstalled = true;
    var wasOnline = ConnectivityStatusBar.online.value;
    ConnectivityStatusBar.online.addListener(() {
      final online = ConnectivityStatusBar.online.value;
      if (online && !wasOnline) unawaited(_autoFlush());
      wasOnline = online;
    });
    WidgetsBinding.instance.addObserver(_AutoFlushObserver());
    unawaited(_autoFlush());
  }

  static Future<void> _autoFlush() async {
    if (!_authed) return;
    // Oflayn o'qilgan/tinglangan joylar ham shu paytda serverga ketadi.
    unawaited(ProgressReporter.syncPending());
    // Sessiyalar serverda hisoblandi — yong'oq/maqsad/seriya yangilansin.
    if (await _flushOnce()) await ActivityHooks.afterSessionEnded();
  }

  // ── Holat ─────────────────────────────────────────────────────────────

  String? _sessionId;
  Future<void>? _starting;
  bool _offline = false; // qolgan heartbeat'lar navbat orqali
  bool _disabled = false; // server rad etdi (kirish yo'q va h.k.)
  bool _ended = false;
  int _seq = 0;
  Timer? _timer;
  ActivityPosition? _startPosition;
  ActivityPosition _position = const ActivityPosition();
  final List<ActivityHeartbeat> _pending = [];

  late DateTime _intervalFrom;
  final List<DateTime> _pageTurns = [];
  DateTime? _lastTurn;
  double _playingSeconds = 0;
  int? _audioPositionSeconds;
  double? _playbackRate;
  bool _foreground = true;

  /// Heartbeat yig'ilishidan oldin (audio: davom etayotgan ijro vaqtini
  /// qo'shib olish uchun).
  VoidCallback? beforeHeartbeat;

  bool get isEnded => _ended;
  bool get isActive => !_ended && !_disabled;

  Map<String, dynamic> get _startBody => ActivityRemoteDataSource.startBody(
    clientSessionId: clientSessionId,
    bookId: bookId,
    format: format,
    startedAt: startedAt,
    deviceId: sl.isRegistered<AuthHiveService>()
        ? sl<AuthHiveService>().getDeviceId()
        : null,
    startPosition: _startPosition,
  );

  /// Sessiyani ochadi (fire-and-forget). Mehmon (token yo'q) — hech narsa.
  void start({ActivityPosition? position}) {
    if (_starting != null || _ended) return;
    if (!_authed) {
      _disabled = true;
      return;
    }
    _startPosition = position;
    if (position != null) _position = position;
    _live.add(clientSessionId);
    _starting = _doStart();
    _timer = Timer.periodic(heartbeatInterval, (_) => _tick());
    // Avvalgi oflayn sessiyalar — ulanish bor-yo'qligini shu yerda bilamiz.
    unawaited(flushQueue());
  }

  Future<void> _doStart() async {
    try {
      final b = _startBody;
      final (id, _) = await _remote.start(
        clientSessionId: b['clientSessionId'] as String,
        bookId: bookId,
        format: format,
        startedAt: startedAt,
        deviceId: b['deviceId'] as String?,
        startPosition: _startPosition,
      );
      if (id.isEmpty) throw ApiException(message: 'sessionId yo\'q');
      _sessionId = id;
      debugPrint('[activity] $format session $id ($clientSessionId)');
    } on ApiException catch (e) {
      if (e.statusCode == null || (e.statusCode! >= 500)) {
        _offline = true; // tarmoq — oflayn rejim
        debugPrint('[activity] start offline: ${e.message}');
      } else {
        _disable('start ${e.statusCode}: ${e.message}');
      }
    } catch (e) {
      _offline = true;
      debugPrint('[activity] start failed: $e');
    }
  }

  void _disable(String why) {
    _disabled = true;
    _timer?.cancel();
    _live.remove(clientSessionId);
    debugPrint('[activity] disabled — $why');
  }

  // ── Kirish: reader / pleyer ───────────────────────────────────────────

  /// E-kitob: sahifa varaqlandi.
  void pageTurn() {
    if (!isActive) return;
    final now = DateTime.now();
    _lastTurn = now;
    if (_pageTurns.length < 200) _pageTurns.add(now);
  }

  /// Audio: ijro etilgan soniyalar (pleyer to'xtaganda/tick'da qo'shiladi).
  void addPlayingSeconds(double seconds) {
    if (!isActive || seconds <= 0) return;
    _playingSeconds += seconds;
  }

  void updatePosition(
    ActivityPosition position, {
    int? audioPositionSeconds,
    double? playbackRate,
  }) {
    _position = position;
    if (audioPositionSeconds != null) {
      _audioPositionSeconds = audioPositionSeconds;
    }
    if (playbackRate != null) _playbackRate = playbackRate;
  }

  void setForeground(bool value) => _foreground = value;

  // ── Heartbeat ─────────────────────────────────────────────────────────

  /// Shu oraliq uchun heartbeat (hisoblanadigan narsa bo'lmasa — `null`).
  ActivityHeartbeat? _build({bool force = false}) {
    beforeHeartbeat?.call();
    final now = DateTime.now();
    final from = _intervalFrom;
    if (!now.isAfter(from)) return null;
    final bool useful;
    if (isAudio) {
      useful = _playingSeconds >= 1;
    } else {
      final last = _lastTurn;
      useful =
          _pageTurns.isNotEmpty ||
          (last != null &&
              now.difference(last) < pageTurnWindow + heartbeatInterval);
    }
    if (!useful && !force) {
      _intervalFrom = now; // bo'sh oraliq — keyingisi shu yerdan
      return null;
    }
    final hb = ActivityHeartbeat(
      seq: ++_seq,
      sentAt: now,
      from: from,
      to: now,
      isAudio: isAudio,
      position: _position,
      pageTurns: List.of(_pageTurns.where((t) => !t.isBefore(from))),
      playingSeconds: math.min(
        _playingSeconds.round(),
        now.difference(from).inSeconds,
      ),
      positionSeconds: _audioPositionSeconds,
      playbackRate: _playbackRate,
      foreground: isAudio
          ? (WidgetsBinding.instance.lifecycleState ==
                AppLifecycleState.resumed)
          : _foreground,
    );
    _intervalFrom = now;
    _pageTurns.clear();
    _playingSeconds = 0;
    return hb;
  }

  void _tick() {
    if (!isActive) return;
    final hb = _build();
    if (hb != null) unawaited(_deliver(hb));
  }

  bool _restarting = false;

  /// Heartbeat'ni yuboradi; tarmoq bo'lmasa — navbatga.
  Future<ActivityResult?> _deliver(ActivityHeartbeat hb) async {
    await _starting;
    if (_disabled) return null;
    final id = _sessionId;
    if (_offline || id == null) {
      _pending.add(hb);
      await _persist();
      return null;
    }
    try {
      final r = await _remote.heartbeat(id, hb);
      ActivityHooks.publish(r);
      return r;
    } on ApiException catch (e) {
      final code = e.statusCode;
      if (code == null || code >= 500) {
        _offline = true;
        _pending.add(hb);
        await _persist();
      } else if (code == 409 && !_restarting) {
        // Server sessiyani yopgan (idle timeout / end) — yangi sessiya.
        _restarting = true;
        try {
          await _restart(hb);
        } finally {
          _restarting = false;
        }
      } else {
        debugPrint('[activity] heartbeat $code: ${e.message}');
      }
      return null;
    }
  }

  Future<void> _restart(ActivityHeartbeat hb) async {
    _live.remove(clientSessionId);
    clientSessionId = _newClientId();
    startedAt = hb.from;
    _startPosition = _position;
    _sessionId = null;
    _seq = 0;
    _live.add(clientSessionId);
    _starting = _doStart();
    await _starting;
    hb.seq = ++_seq;
    if (_sessionId != null) {
      try {
        ActivityHooks.publish(await _remote.heartbeat(_sessionId!, hb));
      } catch (_) {}
    } else if (_offline) {
      _pending.add(hb);
      await _persist();
    }
  }

  /// Navbatdan tashqari heartbeat (V2ReaderEnd oldidan, kitob oxirida):
  /// joriy yig'indilarni qaytaradi. Oflayn/xato — `null`.
  Future<ActivityResult?> flushNow({
    Duration timeout = const Duration(seconds: 3),
  }) async {
    if (!isActive) return null;
    final hb = _build(force: true);
    if (hb == null) return null;
    try {
      return await _deliver(hb).timeout(timeout, onTimeout: () => null);
    } catch (_) {
      return null;
    }
  }

  Future<void> _persist({Map<String, dynamic>? end}) async {
    try {
      await queue.put(
        clientSessionId,
        ActivityOfflineQueue.batchItem(
          start: _startBody,
          heartbeats: _pending,
          end: end,
        ),
      );
    } catch (e) {
      debugPrint('[activity] persist failed: $e');
    }
  }

  // ── Yakun ─────────────────────────────────────────────────────────────

  /// Sessiyani yopadi (reader/pleyer yopilganda, ilova fonga ketganda).
  /// Javobni kutish shart emas — natija [ActivityHooks] orqali tarqaladi.
  Future<ActivityResult?> end({
    ActivityPosition? position,
    List<int> chaptersCompleted = const [],
  }) async {
    if (_ended) return null;
    _ended = true;
    _timer?.cancel();
    if (_disabled || _starting == null) {
      _live.remove(clientSessionId);
      return null;
    }
    if (position != null) _position = position;
    final last = _build();
    final endedAt = DateTime.now();
    final endBody = ActivityRemoteDataSource.endBody(
      endedAt: endedAt,
      endPosition: _position,
      chaptersCompleted: chaptersCompleted,
    );
    ActivityResult? result;
    try {
      if (last != null) await _deliver(last);
      await _starting;
      final id = _sessionId;
      if (_disabled) return null;
      if (!_offline && id != null) {
        try {
          result = await _remote.end(
            id,
            endedAt: endedAt,
            endPosition: _position,
            chaptersCompleted: chaptersCompleted,
          );
          await queue.remove(clientSessionId);
          ActivityHooks.publish(result);
        } on ApiException catch (e) {
          final code = e.statusCode;
          if (code == null || code >= 500) {
            _offline = true;
          } else {
            // 409 — allaqachon yopilgan; boshqasi — tuzatib bo'lmaydi.
            debugPrint('[activity] end $code: ${e.message}');
            await queue.remove(clientSessionId);
          }
        }
      }
      if (_offline) {
        await _persist(end: endBody);
        _live.remove(clientSessionId);
        await flushQueue(); // tarmoq qaytgan bo'lsa — darhol
      }
    } finally {
      _live.remove(clientSessionId);
      unawaited(ActivityHooks.afterSessionEnded());
    }
    return result;
  }
}

/// Ilova fondan qaytganda oflayn navbatni yuboradi.
class _AutoFlushObserver with WidgetsBindingObserver {
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      unawaited(ActivitySession._autoFlush());
    }
  }
}
