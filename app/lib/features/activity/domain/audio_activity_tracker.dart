import 'dart:async';

import 'package:easy_localization/easy_localization.dart';

import '../../../core/localization/locale_keys.g.dart';
import '../../../core/router/app_router.dart';
import '../../../core/services/audio_player_service.dart';
import '../../../core/utils/toast_helper.dart';
import '../../gamification/data/gamification_repository.dart';
import '../../gamification/presentation/gamification_celebrations.dart';
import '../../library/presentation/progress_reporter.dart';
import '../data/activity_models.dart';
import 'activity_session.dart';

/// Audio faollik sessiyasi — sahifaga emas, PLEYERGA bog'liq (BACKEND_API
/// §4.2): tinglash sahifasi yopilib, fonda ijro davom etsa ham heartbeat
/// yuboriladi.
///
/// - Ijro boshlandi → sessiya (yo'q bo'lsa) ochiladi; boshqa kitob — eskisi
///   yopiladi.
/// - Faqat haqiqatan ijro etilgan vaqt (`playingSeconds`) hisoblanadi.
/// - Pauza [_idleEnd] dan uzoq davom etsa yoki pleyer yopilsa (`stop`) —
///   sessiya yopiladi. Ilova o'ldirilsa — server `sessionIdleTimeoutSec`
///   bo'yicha o'zi yopadi.
/// - Preview (bepul parcha) hisoblanmaydi (Q16).
class AudioActivityTracker {
  AudioActivityTracker._();

  static final AudioActivityTracker instance = AudioActivityTracker._();

  static const Duration _idleEnd = Duration(minutes: 4);

  bool _attached = false;
  ActivitySession? _session;
  DateTime? _playStart;
  Timer? _idleTimer;

  String? _percentBook;
  double? _percent;

  /// Pleyer notifier'lariga bir marta ulanadi (idempotent). Tinglash sahifasi
  /// ochilganda chaqiriladi.
  void ensureAttached() {
    if (_attached) return;
    _attached = true;
    final a = AudioPlayerService.instance;
    a.isPlayingNotifier.addListener(_onPlaying);
    a.isBookActiveNotifier.addListener(_onActive);
    a.bookCompletedNotifier.addListener(_onBookCompleted);
    if (a.isPlayingNotifier.value) _onPlaying();
  }

  /// Oxirgi bob tugadi: progress va sessiya darhol yuboriladi (navbatdan
  /// tashqari heartbeat). Server 95% ni ko'rib `BOOK_FINISHED` qaytarsa —
  /// alohida ekran ochilmaydi (qaror: audio uchun V2RateBook yo'q), qisqa
  /// xabar chiqadi va bayram tasdiqlanadi (aks holda kutilayotgan bo'lib
  /// osilib qolardi — uni faqat e-kitob ekrani ko'rsatadi).
  Future<void> _onBookCompleted() async {
    final a = AudioPlayerService.instance;
    final bookId = a.currentBookId;
    if (bookId == null || a.isPreview) return;
    _onBgPosition();
    unawaited(_bgProgress?.flush());
    final s = _session;
    if (s == null || s.bookId != bookId) return;
    _accumulate();
    final r = await s.flushNow();
    if (r == null) return;
    for (final c in r.celebrations) {
      if (c['type'] != 'BOOK_FINISHED') continue;
      final payload = c['payload'] is Map ? c['payload'] as Map : const {};
      final forBook = payload['bookId']?.toString();
      if (forBook != null && forBook != bookId) continue;
      final id = c['id']?.toString();
      if (id != null && id.isNotEmpty) {
        GamCelebrationPresenter.instance.bookFinishedShown(id);
        unawaited(
          GamificationRepository.instance
              .ackCelebrations([id])
              .catchError((Object _) {}),
        );
      }
      final acorns = payload['acorns'];
      final ctx = AppRouter.rootNavigatorKey.currentContext;
      if (ctx != null && ctx.mounted) {
        AppToast.showSuccess(
          ctx,
          message: acorns is num && acorns > 0
              ? LocaleKeys.v2player_book_finished_acorns.tr(
                  args: ['${acorns.toInt()}'],
                )
              : LocaleKeys.v2player_book_finished.tr(),
        );
      }
      break;
    }
  }

  /// Tinglash sahifasi hisoblagan butun kitob foizi (boblar davomiyligidan).
  void reportPercent(String bookId, double percent) {
    _percentBook = bookId;
    _percent = percent;
  }

  /// Serverga yuborilayotgan butun kitob foizi (0–100) — [bookId] uchun
  /// bo'lsa. "Davom et" jonli ko'rsatkichi shundan oladi: boblar *soni*
  /// bo'yicha hisob 10 soatlik kitobda 1-bob boshini 2% ko'rsatardi, server
  /// esa (davomiylik bo'yicha) 0% saqlardi — qayta ochilganda 2% → 0%.
  double? percentFor(String bookId) =>
      _percentBook == bookId ? _percent : null;

  // ── Mini-pleyer rejimidagi progress (`PUT /progress`) ─────────────────
  //
  // Tinglash sahifasi ochiq bo'lsa progressni sahifa o'zi yuboradi. Sahifa
  // yig'ilganda (ijro fonda davom etadi) — shu yerda davom ettiriladi;
  // sahifa qayta ochilganda ([reclaimProgress]), pleyer boshqa kitobga
  // o'tganda yoki yopilganda to'xtaydi (yakuniy qiymat yuboriladi).

  ProgressReporter? _bgProgress;
  double Function(Duration pos, Duration dur)? _bgPercentOf;

  /// Tinglash sahifasi yopildi, [bookId] pleyerda qoldi. [percentOf] —
  /// sahifadagi butun kitob foizi hisobi (boblar davomiyligidan).
  void handOffProgress(
    String bookId, {
    required double Function(Duration pos, Duration dur) percentOf,
  }) {
    _stopBgProgress();
    final a = AudioPlayerService.instance;
    if (a.currentBookId != bookId ||
        a.isPreview ||
        !a.isBookActiveNotifier.value) {
      return;
    }
    _bgProgress = ProgressReporter(bookId: bookId, format: 'AUDIO');
    _bgPercentOf = percentOf;
    a.positionNotifier.addListener(_onBgPosition);
  }

  /// Shu kitobning tinglash sahifasi qayta ochildi — progressni u yuboradi.
  void reclaimProgress(String bookId) {
    if (_bgProgress?.bookId == bookId) _stopBgProgress();
  }

  void _onBgPosition() {
    final r = _bgProgress;
    final percentOf = _bgPercentOf;
    if (r == null || percentOf == null) return;
    final a = AudioPlayerService.instance;
    if (a.currentBookId != r.bookId || !a.isBookActiveNotifier.value) {
      _stopBgProgress();
      return;
    }
    // Faqat ijro paytida: bob almashayotganda (yangi bob yuklanguncha
    // pauza) pozitsiya/bob juftligi bir zum mos kelmaydi.
    if (!a.isPlayingNotifier.value && !a.isCompleted) return;
    final dur = a.durationNotifier.value;
    if (dur.inMilliseconds <= 0) return;
    final pos = a.isCompleted ? dur : a.positionNotifier.value;
    final percent = percentOf(pos, dur);
    r.update(
      position: pos.inSeconds,
      percent: percent,
      chapterIndex: a.currentChapterOrder,
    );
    reportPercent(r.bookId, percent);
  }

  void _stopBgProgress() {
    final r = _bgProgress;
    if (r == null) return;
    AudioPlayerService.instance.positionNotifier.removeListener(_onBgPosition);
    _bgProgress = null;
    _bgPercentOf = null;
    r.dispose(); // yakuniy qiymat
  }

  ActivityPosition _position() {
    final a = AudioPlayerService.instance;
    final id = a.currentBookId;
    return ActivityPosition(
      percent: id != null && id == _percentBook ? _percent : null,
      chapterIndex: a.currentChapterOrder,
    );
  }

  void _onPlaying() {
    final a = AudioPlayerService.instance;
    if (a.isPlayingNotifier.value) {
      final id = a.currentBookId;
      if (id == null || a.isPreview) return;
      _idleTimer?.cancel();
      final s = _session;
      if (s != null && (s.bookId != id || !s.isActive)) {
        _end(accumulate: false); // pleyer allaqachon yangi kitobda
      }
      if (_session == null) {
        final session = ActivitySession(bookId: id, format: 'AUDIO')
          ..beforeHeartbeat = _accumulate;
        _session = session;
        session.start(position: _position());
        if (!session.isActive) {
          _session = null; // mehmon
          return;
        }
      }
      _playStart = DateTime.now();
    } else {
      _accumulate();
      _playStart = null;
      if (_session != null) {
        _idleTimer?.cancel();
        _idleTimer = Timer(_idleEnd, _end);
      }
    }
  }

  void _onActive() {
    if (!AudioPlayerService.instance.isBookActiveNotifier.value) {
      _stopBgProgress();
      _end();
    }
  }

  /// Davom etayotgan ijro vaqtini va joriy joyni sessiyaga o'tkazadi.
  void _accumulate() {
    final s = _session;
    if (s == null) return;
    final a = AudioPlayerService.instance;
    s.updatePosition(
      _position(),
      audioPositionSeconds: a.positionNotifier.value.inSeconds,
      playbackRate: a.speedNotifier.value,
    );
    final start = _playStart;
    if (start == null) return;
    final now = DateTime.now();
    s.addPlayingSeconds(now.difference(start).inMilliseconds / 1000);
    _playStart = a.isPlayingNotifier.value ? now : null;
  }

  void _end({bool accumulate = true}) {
    _idleTimer?.cancel();
    _idleTimer = null;
    if (accumulate) _accumulate();
    final s = _session;
    _session = null;
    _playStart = null;
    if (s == null) return;
    unawaited(s.end());
  }
}
