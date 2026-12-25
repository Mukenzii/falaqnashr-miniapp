import 'dart:async';
import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../../../injection_container.dart';
import '../data/models/library_models.dart';
import '../domain/usecases/library_usecases.dart';

/// Throttled reading/listening progress reporter (BACKEND_API §3.18):
/// `PUT /books/:id/progress` is sent at most once per [_interval] (30s), plus
/// once immediately on the first update (so the book enters "continue"/"now
/// reading") and once on [dispose]. [fetchSaved] reads the resume position.
///
/// Yuboriladi: `percent` (butun kitob, o'nlik), `position`, `chapterIndex`
/// (AUDIO — backend bob `order`i; EBOOK — `toc[]` indeksi), `printPage` va
/// `clientUpdatedAt` (yozuv qurilmada yaratilgan vaqt — oflayn/kechikkan
/// so'rov yangisini bosib ketmasin).
class ProgressReporter {
  ProgressReporter({required this.bookId, required this.format})
    : _put = sl<PutProgressUseCase>(),
      _get = sl<GetProgressUseCase>();

  final String bookId;
  final String format; // 'EBOOK' | 'AUDIO'
  final PutProgressUseCase _put;
  final GetProgressUseCase _get;

  static const Duration _interval = Duration(seconds: 30);
  Timer? _timer;
  int _position = 0;
  double _percent = 0;
  int? _chapterIndex;
  int? _printPage;
  DateTime? _at;
  bool _dirty = false;
  bool _sending = false;

  // ── Qurilmadagi nusxa (oflayn) ─────────────────────────────────────────
  // Har [update] qurilmaga ham yoziladi: internetsiz ochilganda joy tiklanadi,
  // yuborilmagan (`pending`) yozuv esa internet qaytganda [syncPending] bilan
  // serverga ketadi. Avval oflayn o'qilgan joy yopilganda yo'qolardi.

  static const String _prefix = 'progress_local_v1:';
  static String _key(String bookId, String format) => '$_prefix$bookId:$format';

  Future<void> _saveLocal({required bool pending}) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(
        _key(bookId, format),
        jsonEncode({
          'position': _position,
          'percent': _percent,
          'chapterIndex': _chapterIndex,
          'printPage': _printPage,
          'at': (_at ?? DateTime.now()).toUtc().toIso8601String(),
          'pending': pending,
        }),
      );
    } catch (_) {}
  }

  static Map<String, dynamic>? _decode(String? raw) {
    if (raw == null) return null;
    try {
      final v = jsonDecode(raw);
      return v is Map<String, dynamic> ? v : null;
    } catch (_) {
      return null;
    }
  }

  /// Saved progress for this [format], or null (resume on open).
  /// Server javobi bo'lmasa (oflayn) yoki qurilmadagi yuborilmagan yozuv
  /// serverdagidan yangi bo'lsa — qurilmadagi joy qaytariladi.
  Future<ProgressModel?> fetchSaved() async {
    final res = await _get(bookId);
    final server = res.fold<ProgressModel?>((_) => null, (list) {
      for (final p in list) {
        if (p.format == format) return p;
      }
      return null;
    });
    Map<String, dynamic>? local;
    try {
      final prefs = await SharedPreferences.getInstance();
      local = _decode(prefs.getString(_key(bookId, format)));
    } catch (_) {}
    if (local == null) return server;
    final localAt = DateTime.tryParse('${local['at']}');
    final serverAt = server?.updatedAt;
    final useLocal =
        server == null ||
        (local['pending'] == true &&
            localAt != null &&
            (serverAt == null || localAt.isAfter(serverAt)));
    if (!useLocal) return server;
    num? n(Object? v) => v is num ? v : null;
    return ProgressModel(
      bookId: bookId,
      format: format,
      position: n(local['position'])?.toInt() ?? 0,
      percent: n(local['percent'])?.toDouble() ?? 0,
      chapterIndex: n(local['chapterIndex'])?.toInt(),
      printPage: n(local['printPage'])?.toInt(),
      finishedAt: server?.finishedAt,
      updatedAt: localAt,
      completedChapters: server?.completedChapters ?? const [],
    );
  }

  /// Internet qaytganda / ilova ochilganda: yuborilmagan joylarni serverga
  /// (`clientUpdatedAt` bilan — server eskisini yangisi ustiga yozmaydi).
  static Future<void> syncPending() async {
    if (_syncing || !sl.isRegistered<PutProgressUseCase>()) return;
    _syncing = true;
    try {
      final prefs = await SharedPreferences.getInstance();
      final put = sl<PutProgressUseCase>();
      for (final key in prefs.getKeys().where((k) => k.startsWith(_prefix))) {
        final m = _decode(prefs.getString(key));
        if (m == null || m['pending'] != true) continue;
        final parts = key.substring(_prefix.length).split(':');
        if (parts.length != 2) continue;
        num? n(Object? v) => v is num ? v : null;
        final res = await put(
          bookId: parts[0],
          format: parts[1],
          position: n(m['position'])?.toInt() ?? 0,
          percent: n(m['percent'])?.toDouble() ?? 0,
          chapterIndex: n(m['chapterIndex'])?.toInt(),
          printPage: n(m['printPage'])?.toInt(),
          clientUpdatedAt: DateTime.tryParse('${m['at']}'),
        );
        if (res.isLeft()) break; // hali oflayn — keyingi safar
        // Shu orada yangi yozuv kelmagan bo'lsa — yuborildi deb belgilaymiz.
        if (prefs.getString(key) == jsonEncode(m)) {
          await prefs.setString(key, jsonEncode({...m, 'pending': false}));
        }
      }
    } catch (_) {
    } finally {
      _syncing = false;
    }
  }

  static bool _syncing = false;

  /// Chiqishda (boshqa akkaunt) — qurilmadagi joylar tozalanadi.
  static Future<void> clearLocal() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      for (final k in prefs.getKeys().where((k) => k.startsWith(_prefix))) {
        await prefs.remove(k);
      }
    } catch (_) {}
  }

  /// Records the latest progress. Throttled — the actual PUT fires immediately
  /// on the first call, then at most once every 30s.
  void update({
    required int position,
    required double percent,
    int? chapterIndex,
    int? printPage,
  }) {
    _position = position;
    _percent = percent.clamp(0, 100).toDouble();
    _chapterIndex = chapterIndex;
    _printPage = printPage;
    _at = DateTime.now();
    _dirty = true;
    unawaited(_saveLocal(pending: true));
    if (_timer == null) {
      _send();
      _timer = Timer.periodic(_interval, (_) => _send());
    }
  }

  /// Yuborish davomida yangi yuborish so'raldi (masalan [dispose] / [flush])
  /// — joriy so'rov tugagach oxirgi qiymat yana bir marta yuboriladi.
  bool _resendAfter = false;

  Future<void> _send() async {
    if (!_dirty) return;
    if (_sending) {
      // Ilgari bu holatda shunchaki qaytilardi: sahifa birinchi (darhol)
      // PUT tugamasdan yopilsa, yakuniy pozitsiya hech qachon yuborilmasdi
      // (taymer allaqachon to'xtagan).
      _resendAfter = true;
      return;
    }
    _dirty = false;
    _sending = true;
    try {
      final res = await _put(
        bookId: bookId,
        format: format,
        position: _position,
        percent: _percent,
        chapterIndex: _chapterIndex,
        printPage: _printPage,
        clientUpdatedAt: _at,
      );
      // Xato bo'lsa keyingi tikda qayta urinish uchun dirty'ni tiklaymiz.
      // Muvaffaqiyat va shu orada yangi qiymat bo'lmasa — qurilmadagi nusxa
      // "yuborildi" bo'ladi.
      res.fold((_) => _dirty = true, (_) {
        if (!_dirty) unawaited(_saveLocal(pending: false));
      });
    } finally {
      _sending = false;
    }
    if (_resendAfter) {
      _resendAfter = false;
      if (_dirty) unawaited(_send());
    }
  }

  /// Oxirgi qiymatni darhol yuboradi (throttle'ni kutmasdan) — masalan ilova
  /// fonga ketganda (o'ldirilsa oxirgi 30 s yo'qolmasin).
  Future<void> flush() => _send();

  /// Flushes the latest progress and stops the timer (call on leaving).
  void dispose() {
    _timer?.cancel();
    _timer = null;
    _send(); // fire-and-forget — yakuniy pozitsiyani yuboradi
  }
}
