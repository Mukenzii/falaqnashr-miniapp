import 'package:flutter/foundation.dart';

/// [perf] — ochilish tezligini qurilmada o'lchash uchun yengil vaqt loglari.
/// FAQAT debug/profile (release'da hech narsa chiqmaydi).
///
/// Qurilmada: `adb logcat | grep "\[perf\]"`
///
/// [PerfTrace] sahifa ochilgan paytdan (initState ≈ route push) boshlab
/// hisoblaydi: `[perf] reader: content ready 812ms (online)`.
class PerfTrace {
  PerfTrace(this.name) : _sw = Stopwatch()..start();

  final String name;
  final Stopwatch _sw;
  final Set<String> _marked = <String>{};

  int get elapsedMs => _sw.elapsedMilliseconds;

  /// [event] hodisasi — sahifa ochilganidan beri o'tgan vaqt bilan.
  /// [once] true bo'lsa shu hodisa faqat birinchi marta yoziladi.
  void mark(String event, {String? detail, bool once = false}) {
    if (kReleaseMode) return;
    if (once && !_marked.add(event)) return;
    final extra = detail == null ? '' : ' ($detail)';
    debugPrint('[perf] $name: $event ${_sw.elapsedMilliseconds}ms$extra');
  }

  /// Bir martalik log (sahifaga bog'lanmagan bosqichlar: kontent, parse).
  static void log(String message) {
    if (kReleaseMode) return;
    debugPrint('[perf] $message');
  }
}
