import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

import '../../../core/storage/bloc_cache.dart';
import '../data/app_config_data_source.dart';
import 'app_config.dart';

/// Ilova konfiguratsiyasi (`GET /api/v1/app-config`) — feature flaglar,
/// viloyatlar va gamifikatsiya bo'limlari uchun yagona manba.
///
/// - Ishga tushganda diskdagi oxirgi qiymat darhol beriladi ([loadCached]),
///   tarmoq so'rovi esa fonda ketadi ([start]) — startup kutmaydi.
/// - Fondan qaytganda ko'pi bilan soatiga bir marta yangilanadi.
/// - `If-None-Match` bilan: o'zgarmagan bo'lsa server `304` qaytaradi.
/// - Hech qachon yuklanmagan bo'lsa ham [AppConfig.empty] — standart flaglar
///   bugungi xulq-atvorga mos (UI hech narsa yo'qotmaydi).
///
/// O'qish: `AppConfigService.flag('gamification.streak')`,
/// `AppConfigService.current.regions`, o'zgarishga obuna —
/// `sl<AppConfigService>().config` ([ValueListenable]).
class AppConfigService {
  AppConfigService({
    required AppConfigRemoteDataSource remote,
    required BlocCache cache,
  })  : _remote = remote,
        _cache = cache {
    _current = this;
  }

  final AppConfigRemoteDataSource _remote;
  final BlocCache _cache;

  static AppConfigService? _current;

  static const String _cacheKey = 'app_config_v1';

  /// Muvaffaqiyatli tekshiruvdan keyin qayta so'ramaslik oralig'i.
  static const Duration refreshInterval = Duration(hours: 1);

  /// Muvaffaqiyatsiz urinishdan keyin (tarmoq yo'q va h.k.) — qisqaroq.
  static const Duration retryInterval = Duration(minutes: 5);

  final ValueNotifier<AppConfig> _config = ValueNotifier(AppConfig.empty);
  String? _etag;
  String? _rawJson;
  DateTime? _lastSuccess;
  DateTime? _lastAttempt;
  Future<void>? _inFlight;
  AppLifecycleListener? _lifecycle;

  /// Joriy konfiguratsiya; o'zgarganda (yangi `configVersion` / tarkib)
  /// tinglovchilar xabardor qilinadi.
  ValueListenable<AppConfig> get config => _config;

  /// Servis hali yaratilmagan bo'lsa (masalan testlarda) — [AppConfig.empty].
  static AppConfig get current => _current?._config.value ?? AppConfig.empty;

  /// Feature flag: server → [fallback] → standart ([AppConfig.defaultFlags]).
  static bool flag(String key, {bool? fallback}) =>
      current.flag(key, fallback: fallback);

  /// Diskdagi oxirgi qiymatni sinxron o'qiydi ([BlocCache.init] dan keyin).
  void loadCached() {
    try {
      final cached = _cache.read(_cacheKey, maxAge: const Duration(days: 365));
      final data = cached?['data'];
      if (data is! Map) return;
      final map = data.map((k, v) => MapEntry(k.toString(), v));
      _etag = cached?['etag'] as String?;
      _rawJson = jsonEncode(map);
      // Hive ichki Map'larni Map<dynamic, dynamic> qaytaradi — JSON orqali
      // toza Map<String, dynamic> ga keltiramiz (tarmoqdan kelgan bilan bir xil).
      _config.value = AppConfig.fromJson(
        jsonDecode(_rawJson!) as Map<String, dynamic>,
      );
    } catch (e) {
      debugPrint('[AppConfig] keshni o\'qishda xato: $e');
    }
  }

  /// Fonda birinchi yuklash + fondan qaytganda soatlik yangilash.
  void start() {
    _lifecycle ??= AppLifecycleListener(onResume: () => unawaited(refresh()));
    unawaited(refresh(force: true));
  }

  /// [force] bo'lmasa oraliq ([refreshInterval] / [retryInterval]) ichida
  /// qayta so'ramaydi. Parallel chaqiruvlar bitta so'rovga birlashadi.
  /// Hech qachon xato tashlamaydi.
  Future<void> refresh({bool force = false}) {
    final running = _inFlight;
    if (running != null) return running;
    if (!force && !_due()) return Future.value();
    final f = _doRefresh().whenComplete(() => _inFlight = null);
    _inFlight = f;
    return f;
  }

  bool _due() {
    final now = DateTime.now();
    final ok = _lastSuccess;
    if (ok != null && now.difference(ok) < refreshInterval) return false;
    final tried = _lastAttempt;
    if (tried != null && now.difference(tried) < retryInterval) return false;
    return true;
  }

  Future<void> _doRefresh() async {
    _lastAttempt = DateTime.now();
    try {
      // Kesh yo'q bo'lsa ETag yubormaymiz — aks holda 304 kelib, ma'lumotsiz
      // qolamiz.
      final etag = _rawJson != null ? _etag : null;
      final res = await _remote.fetch(etag: etag);
      _lastSuccess = DateTime.now();
      if (res.notModified) {
        // Logout BlocCache'ni tozalaydi — diskdagi nusxani tiklaymiz.
        if (_cache.read(_cacheKey, maxAge: const Duration(days: 365)) == null) {
          await _persist();
        }
        return;
      }
      final data = res.data!;
      final json = jsonEncode(data);
      _etag = res.etag;
      if (json != _rawJson) {
        _rawJson = json;
        _config.value = AppConfig.fromJson(data);
      }
      await _persist();
    } catch (e) {
      debugPrint('[AppConfig] yangilashda xato: $e');
    }
  }

  Future<void> _persist() async {
    final raw = _rawJson;
    if (raw == null) return;
    await _cache.write(_cacheKey, {
      'etag': _etag,
      'data': jsonDecode(raw),
    });
  }

  @visibleForTesting
  void debugSetConfig(AppConfig config) => _config.value = config;

  void dispose() {
    _lifecycle?.dispose();
    _lifecycle = null;
    if (identical(_current, this)) _current = null;
  }
}
