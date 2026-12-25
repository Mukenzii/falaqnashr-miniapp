import 'package:easy_localization/easy_localization.dart';

import '../../../../core/localization/locale_keys.g.dart';

/// Pleyer vaqt/tezlik yozuvlari (dizayndagi formatlar).
class ListenFormat {
  ListenFormat._();

  /// "0:16", "13:54", "1:05:09".
  static String clock(Duration d) {
    final v = d.isNegative ? Duration.zero : d;
    final h = v.inHours;
    final m = v.inMinutes.remainder(60);
    final s = v.inSeconds.remainder(60).toString().padLeft(2, '0');
    if (h > 0) return '$h:${m.toString().padLeft(2, '0')}:$s';
    return '$m:$s';
  }

  /// Dizayndagi `toFixed(2).replace(/0$/, '')`: 1.1 → "1.1", 1.25 → "1.25",
  /// 1 → "1.0", 2 → "2.0".
  static String speed(double v) {
    final s = v.toStringAsFixed(2);
    return s.endsWith('0') ? s.substring(0, s.length - 1) : s;
  }

  /// Tezlik chiplari: 0.75 → "0.75", 1 → "1", 1.5 → "1.5".
  static String speedShort(double v) {
    var s = v.toStringAsFixed(2);
    while (s.contains('.') && (s.endsWith('0') || s.endsWith('.'))) {
      s = s.substring(0, s.length - 1);
    }
    return s;
  }

  /// Aniq davomiylik — ilovaning hamma joyida bir xil (kitob sahifasi,
  /// boblar, taymer): "15 soat", "1 soat 49 daq", "6 daq 30 son", "24 son".
  /// Yaxlitlanmaydi; soniyalar faqat bir soatdan qisqada ko'rsatiladi.
  static String exact(int seconds) {
    final v = seconds < 0 ? 0 : seconds;
    final h = v ~/ 3600;
    final m = (v % 3600) ~/ 60;
    final s = v % 60;
    if (h > 0) {
      return m > 0
          ? LocaleKeys.v2player_duration_hm.tr(args: ['$h', '$m'])
          : LocaleKeys.v2player_duration_h.tr(args: ['$h']);
    }
    if (m > 0) {
      return s > 0
          ? LocaleKeys.v2player_duration_ms.tr(args: ['$m', '$s'])
          : LocaleKeys.v2player_duration_m.tr(args: ['$m']);
    }
    return LocaleKeys.v2player_duration_s.tr(args: ['$s']);
  }

  /// Boblar jami davomiyligi — [exact].
  static String total(int seconds) => exact(seconds);
}
