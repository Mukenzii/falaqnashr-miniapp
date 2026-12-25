import 'package:falaq_nashr/core/platform/plat.dart';
import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:firebase_remote_config/firebase_remote_config.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_alice/alice.dart';
import 'package:flutter_alice/core/alice_dio_interceptor.dart';

import '../router/app_router.dart';
import '../services/app_update_service.dart';
import '../storage/auth_hive_service.dart';
import '../../injection_container.dart';

/// HTTP inspektor (flutter_alice) — Firebase Remote Config'dan boshqariladi.
///
/// Kalitlar:
/// * `http_inspector` — ikkala platformada yoqish;
/// * `http_inspector_android` / `http_inspector_ios` — faqat shu platformada;
/// * `http_inspector_users` — vergul bilan telefon raqamlar
///   (`998901234567, 998932640705`). Bo'sh bo'lsa — HAMMA foydalanuvchiga.
///
/// Yoqilganda ekranda yashil bubble (so'rovlar soni) chiqadi, bosilsa
/// so'rovlar ro'yxati ochiladi. O'chiq paytda so'rovlar umuman yig'ilmaydi;
/// o'chirilganda yig'ilganlari xotiradan tozalanadi (ularda token bor).
/// Real-time Remote Config orqali konsoldagi o'zgarish bir necha soniyada
/// ilovaga yetadi ([AppUpdateService.onConfigChanged]).
class HttpInspector {
  HttpInspector._();

  static final HttpInspector instance = HttpInspector._();

  static const String kBoth = 'http_inspector';
  static const String kAndroid = 'http_inspector_android';
  static const String kIos = 'http_inspector_ios';
  static const String kUsers = 'http_inspector_users';

  /// Remote Config standartlari (`AppUpdateService` ga qo'shiladi).
  static const Map<String, dynamic> defaults = {
    kBoth: false,
    kAndroid: false,
    kIos: false,
    kUsers: '',
  };

  /// Inspektor shu qurilmada, shu foydalanuvchi uchun yoqilganmi.
  final ValueNotifier<bool> active = ValueNotifier<bool>(false);

  /// Yig'ilgan so'rovlar soni (bubble'dagi raqam).
  final ValueNotifier<int> calls = ValueNotifier<int>(0);

  Alice? _alice;
  AliceDioInterceptor? _aliceDio;
  StreamSubscription<void>? _configSub;
  StreamSubscription<Object?>? _callsSub;

  /// Dio'ga qo'shiladigan interceptor: faol bo'lmasa hech narsa qilmaydi.
  late final Interceptor dioInterceptor = _GatedAliceInterceptor(this);

  void start() {
    _configSub ??= AppUpdateService.instance.onConfigChanged.listen(
      (_) => refresh(),
    );
    refresh();
  }

  /// Remote Config va joriy foydalanuvchi bo'yicha holatni qayta hisoblaydi.
  void refresh() {
    final on = _computeActive();
    if (on == active.value) return;
    active.value = on;
    if (on) {
      _ensureAlice();
    } else {
      _aliceDio?.aliceCore.removeCalls();
      calls.value = 0;
    }
  }

  void showInspector() {
    if (!active.value) return;
    _ensureAlice().showInspector();
  }

  bool _computeActive() {
    try {
      final rc = FirebaseRemoteConfig.instance;
      final platformOn = platIsIOS
          ? rc.getBool(kIos)
          : platIsAndroid
          ? rc.getBool(kAndroid)
          : false;
      if (!(rc.getBool(kBoth) || platformOn)) return false;
      return _userAllowed(rc.getString(kUsers));
    } catch (e) {
      debugPrint('HttpInspector: Remote Config o\'qilmadi: $e');
      return false;
    }
  }

  /// Ro'yxat bo'sh — hamma; aks holda joriy telefon raqami ro'yxatda bo'lsin
  /// (oxirgi 9 raqam bo'yicha: `+998 93 264 07 05` = `932640705`).
  bool _userAllowed(String raw) {
    final list = raw
        .split(RegExp(r'[,;\s]+'))
        .map(_last9)
        .where((p) => p.isNotEmpty)
        .toSet();
    if (list.isEmpty) return true;
    String? phone;
    try {
      phone = sl<AuthHiveService>().getUserPhone();
    } catch (_) {
      phone = null;
    }
    final me = _last9(phone);
    return me.isNotEmpty && list.contains(me);
  }

  static String _last9(String? v) {
    final d = (v ?? '').replaceAll(RegExp(r'\D'), '');
    return d.length > 9 ? d.substring(d.length - 9) : d;
  }

  Alice _ensureAlice() {
    final existing = _alice;
    if (existing != null) return existing;
    final alice = Alice(
      navigatorKey: AppRouter.rootNavigatorKey,
      // Alice'ning o'z bubble'i o'chirib bo'lmaydigan overlay — o'rniga
      // [HttpInspectorBubble] ishlatiladi.
      showNotification: false,
      showInspectorOnShake: false,
    );
    final dio = alice.getDioInterceptor();
    _callsSub = dio.aliceCore.callsSubject.listen((list) {
      calls.value = list.length;
    });
    _alice = alice;
    _aliceDio = dio;
    return alice;
  }

  @visibleForTesting
  void debugReset() {
    _configSub?.cancel();
    _configSub = null;
    _callsSub?.cancel();
    active.value = false;
    calls.value = 0;
  }
}

/// Faol bo'lsagina Alice'ga uzatadi. Login/chiqish bilan foydalanuvchi
/// almashganda holat har so'rovda yangilanadi (ro'yxat telefon bo'yicha).
class _GatedAliceInterceptor extends Interceptor {
  _GatedAliceInterceptor(this._owner);

  final HttpInspector _owner;

  AliceDioInterceptor? get _target =>
      _owner.active.value ? (_owner.._ensureAlice())._aliceDio : null;

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    _owner.refresh();
    final t = _target;
    if (t == null) return handler.next(options);
    t.onRequest(options, handler);
  }

  @override
  void onResponse(Response response, ResponseInterceptorHandler handler) {
    final t = _target;
    if (t == null) return handler.next(response);
    t.onResponse(response, handler);
  }

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    final t = _target;
    if (t == null) return handler.next(err);
    t.onError(err, handler);
  }
}
