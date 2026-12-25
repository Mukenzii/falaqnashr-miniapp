import 'web_media_interceptor.dart';
import '../debug/http_inspector.dart';
import '../../features/library/presentation/progress_reporter.dart';
import 'dart:async';
import 'dart:convert';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:dio/dio.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart' show kDebugMode, kIsWeb;
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:talker_dio_logger/talker_dio_logger_interceptor.dart';
import 'package:talker_dio_logger/talker_dio_logger_settings.dart';
import '../constants/api_constants.dart';
import '../errors/api_exception.dart';
import '../localization/locale_keys.g.dart';
import '../router/app_router.dart';
import '../router/app_routes.dart';
import '../services/audio_player_service.dart';
import '../storage/auth_hive_service.dart';
import '../utils/toast_helper.dart';
import 'cache_interceptor.dart';
import 'connectivity_interceptor.dart';
import 'http_cache.dart';
import '../storage/bloc_cache.dart';
import '../../injection_container.dart';
import '../../features/market/domain/book_access_cache.dart';
import '../../features/content/domain/decrypted_content_cache.dart';
import '../../features/ebook_reader/data/epub_text_extractor.dart';
import '../../features/gamification/data/gamification_repository.dart';
import '../../features/activity/data/activity_offline_queue.dart';

class DioClient {
  final Dio _dio;
  final AuthHiveService _authHiveService;
  final HttpCache _httpCache;
  final Connectivity _connectivity;

  DioClient({
    required Dio dio,
    required AuthHiveService authHiveService,
    required HttpCache httpCache,
    required Connectivity connectivity,
  }) : _dio = dio,
       _authHiveService = authHiveService,
       _httpCache = httpCache,
       _connectivity = connectivity {
    _dio.options = BaseOptions(
      baseUrl: ApiConstants.mainBaseUrl,
      connectTimeout: const Duration(seconds: 30),
      receiveTimeout: const Duration(seconds: 30),
      responseType: ResponseType.json,
    );
    _addInterceptors();
  }

  void _addInterceptors() {
    // Kesh birinchi — tegganda auth tekshiruvi ham, tarmoq ham o'tkazib yuboriladi.
    // Web build: storage links must go through the same-origin proxy. Added
    // first, so the cache below stores the already rewritten response.
    if (kIsWeb) _dio.interceptors.add(WebMediaInterceptor());
    _dio.interceptors.add(CacheInterceptor(_httpCache));
    // Keshdan keyin: keshlangan GET offline'da ham beriladi, qolgan so'rovlar
    // esa 30s timeout kutmasdan darhol rad etiladi.
    _dio.interceptors.add(ConnectivityInterceptor(_connectivity));
    _dio.interceptors.add(
      AuthInterceptor(_dio, _authHiveService, httpCache: _httpCache),
    );
    // Faqat debug: release'da har javobni JSON qilib chop etish UI isolate'ni
    // band qiladi va log tarixini xotirada ushlab turadi. Header'lar debug'da
    // ham chiqarilmaydi — `Authorization: Bearer` token logga tushmasin.
    if (kDebugMode) {
      _dio.interceptors.add(
        TalkerDioLogger(
          settings: const TalkerDioLoggerSettings(
            printRequestHeaders: false,
            printResponseHeaders: false,
            printRequestData: true,
            printResponseData: true,
            printErrorData: true,
          ),
        ),
      );
    }
    // Eng oxirida: Authorization qo'shilgan holatdagi haqiqiy so'rov ko'rinsin.
    // Remote Config bilan yoqilmagan bo'lsa hech narsa qilmaydi.
    _dio.interceptors.add(HttpInspector.instance.dioInterceptor);
  }

  /// `--dart-define=HTTP_TRACE=true` — release build'da ham har so'rovga
  /// bitta qator log (`[http] GET /books 200 412ms NET`): tezlik va kesh
  /// auditi uchun. Header/body chiqarilmaydi. Odatiy build'da o'chiq.
  static const bool _trace = bool.fromEnvironment('HTTP_TRACE');

  static void _traceLog(
    String method,
    String url,
    Map<String, dynamic>? query,
    Object status,
    Stopwatch sw, {
    bool fromCache = false,
  }) {
    final q = (query == null || query.isEmpty)
        ? ''
        : '?${query.entries.map((e) => '${e.key}=${e.value}').join('&')}';
    // `print` — release'da `debugPrint` o'chirilgan (main.dart).
    // ignore: avoid_print
    print(
      '[http] $method $url$q $status ${sw.elapsedMilliseconds}ms '
      '${fromCache ? 'HIT' : 'NET'}',
    );
  }

  Future<Response> request({
    required String method,
    required String url,
    dynamic data,
    Map<String, dynamic>? queryParams,
    Options? options,
  }) async {
    final sw = _trace ? (Stopwatch()..start()) : null;
    try {
      final r = await _dio.request(
        url,
        data: data,
        queryParameters: queryParams,
        options: (options ?? Options()).copyWith(method: method),
      );
      if (sw != null) {
        _traceLog(
          method,
          url,
          queryParams,
          r.statusCode ?? 0,
          sw,
          fromCache: r.extra['fromCache'] == true,
        );
      }
      return r;
    } on DioException catch (dioError) {
      if (sw != null) {
        _traceLog(
          method,
          url,
          queryParams,
          dioError.response?.statusCode ?? dioError.type.name,
          sw,
        );
      }
      throw ApiException.fromDioError(dioError);
    } catch (e) {
      throw ApiException(message: e.toString());
    }
  }

  Future<Response> get({
    required String url,
    Map<String, dynamic>? queryParams,
    Options? options,
  }) => request(
    method: "GET",
    url: url,
    queryParams: queryParams,
    options: options,
  );

  Future<Response> post({
    required String url,
    dynamic data,
    Options? options,
  }) => request(method: "POST", url: url, data: data, options: options);

  Future<Response> patch({
    required String url,
    dynamic data,
    Options? options,
  }) => request(method: "PATCH", url: url, data: data, options: options);

  Future<Response> put({required String url, dynamic data, Options? options}) =>
      request(method: "PUT", url: url, data: data, options: options);

  Future<Response> delete({
    required String url,
    dynamic data,
    Options? options,
  }) => request(method: "DELETE", url: url, data: data, options: options);
}

class AuthInterceptor extends Interceptor {
  final Dio _dio;
  final AuthHiveService _authService;
  Completer<_RefreshResult>? _refreshCompleter;
  String? _lastRejectionCode;
  String? _lastRejectionMessage;

  /// Majburiy logout'da tozalanadi (ixtiyoriy — testlarda berilmaydi).
  final HttpCache? _httpCache;

  AuthInterceptor(this._dio, this._authService, {HttpCache? httpCache})
    : _httpCache = httpCache;

  // ── JWT exp decoder ──────────────────────────────────────────────────────
  DateTime? _getTokenExpiry(String token) {
    try {
      final parts = token.split('.');
      if (parts.length != 3) return null;
      final payload = parts[1];
      final normalized = base64Url.normalize(payload);
      final decoded = utf8.decode(base64Url.decode(normalized));
      final map = json.decode(decoded) as Map<String, dynamic>;
      final exp = map['exp'] as int?;
      if (exp == null) return null;
      return DateTime.fromMillisecondsSinceEpoch(exp * 1000);
    } catch (_) {
      return null;
    }
  }

  bool _isExpired(String? token) {
    if (token == null || token.isEmpty) return true;
    final expiry = _getTokenExpiry(token);
    if (expiry == null) return false;
    // 30 second buffer so we refresh slightly before expiry
    return DateTime.now().isAfter(expiry.subtract(const Duration(seconds: 30)));
  }

  // ── onRequest: proactive refresh if access token is already expired ──────
  @override
  void onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    // ── Inject current app locale as x-lang header for ALL requests ───────
    try {
      final prefs = await SharedPreferences.getInstance();
      final locale = prefs.getString('locale') ?? 'uz';
      options.headers['x-lang'] = locale;
    } catch (_) {
      options.headers['x-lang'] = 'uz'; // fallback to Uzbek
    }

    // Skip auth header injection for all auth endpoints. `/app-config` —
    // ochiq va foydalanuvchiga bog'liq emas: ilova ishga tushishida (UI hali
    // yo'q) token yangilash/logout oqimini qo'zg'atmasin.
    if (options.path.contains('/auth/otp/') ||
        options.path.contains('/auth/refresh') ||
        options.path.endsWith('/app-config')) {
      return handler.next(options);
    }

    final accessToken = _authService.getAccessToken();

    if (accessToken != null && !_isExpired(accessToken)) {
      options.headers['Authorization'] = 'Bearer $accessToken';
      return handler.next(options);
    }

    // Guest mode: no token → proceed without auth header.
    if (accessToken == null || accessToken.isEmpty) {
      return handler.next(options);
    }

    // Token expired proactively — try to refresh before the request
    final result = await _tryRefresh();
    if (result == _RefreshResult.success) {
      final newToken = _authService.getAccessToken();
      if (newToken != null) {
        options.headers['Authorization'] = 'Bearer $newToken';
      }
      return handler.next(options);
    } else if (result == _RefreshResult.transient) {
      // Tarmoq/server vaqtinchalik javob bermadi — bu sessiya tugagani EMAS.
      // So'rovni eski token bilan yuboramiz: server 401 bersa, onError yana
      // urinadi; bo'lmasa foydalanuvchi oddiy tarmoq xatosini ko'radi va
      // tizimda qoladi. (Ilgari bu yerda darhol logout bo'lardi — ilova
      // yangilangach sekin tarmoqda foydalanuvchilar chiqarib yuborilardi.)
      options.headers['Authorization'] = 'Bearer $accessToken';
      return handler.next(options);
    } else {
      _handleLogout(code: _lastRejectionCode, message: _lastRejectionMessage);
      return handler.reject(
        DioException(
          requestOptions: options,
          type: DioExceptionType.cancel,
          error: 'Session expired',
        ),
      );
    }
  }

  // ── onError: reactive refresh on unexpected 401 ──────────────────────────
  @override
  void onError(DioException err, ErrorInterceptorHandler handler) async {
    if (err.response?.statusCode == 401 &&
        !err.requestOptions.path.contains('/auth/otp/') &&
        !err.requestOptions.path.contains('/auth/refresh')) {
      final current = _authService.getAccessToken();
      if (current == null || current.isEmpty) {
        return handler.next(err);
      }
      // Yangi token bilan qayta yuborilgan so'rov yana 401 oldi — bu sessiya
      // emas, so'rovning o'zi rad etilgan (masalan noto'g'ri OAuth token).
      // Qayta refresh/retry qilinsa cheksiz aylanardi.
      if (err.requestOptions.extra[_authRetriedKey] == true) {
        return handler.next(err);
      }

      // Boshqa qurilmadan kirilgan — refresh foydasiz, aniq sabab bilan logout.
      final body = _errorBody(err.response?.data);
      if (body.code == 'SESSION_REPLACED') {
        _handleLogout(code: body.code, message: body.message);
        return handler.next(err);
      }

      // Bu so'rov ESKI token bilan ketgan, lekin tokenni boshqa parallel
      // so'rov allaqachon yangilab bo'lgan: qayta refresh QILMAYMIZ (refresh
      // token rotatsiyasi — ortiqcha chaqiruv keraksiz), yangi token bilan
      // shunchaki qayta yuboramiz.
      final sent = err.requestOptions.headers['Authorization'];
      if (sent != null && sent != 'Bearer $current' && !_isExpired(current)) {
        return _retry(err, handler, current);
      }

      final result = await _tryRefresh();
      if (result == _RefreshResult.success) {
        final newToken = _authService.getAccessToken();
        return _retry(err, handler, newToken);
      } else if (result == _RefreshResult.rejected) {
        // Server refresh tokenni aniq rad etdi — sessiya tugagan.
        _handleLogout(code: _lastRejectionCode, message: _lastRejectionMessage);
        return handler.next(err);
      } else {
        // Vaqtinchalik xato (tarmoq yo'q, timeout, 5xx) — logout QILMAYMIZ,
        // xatoni chaqiruvchiga qaytaramiz; keyingi urinishda yana refresh bo'ladi.
        return handler.next(err);
      }
    }
    return handler.next(err);
  }

  Future<void> _retry(
    DioException err,
    ErrorInterceptorHandler handler,
    String? token,
  ) async {
    err.requestOptions.headers['Authorization'] = 'Bearer $token';
    err.requestOptions.extra[_authRetriedKey] = true;
    try {
      final retryResponse = await _dio.fetch(err.requestOptions);
      return handler.resolve(retryResponse);
    } on DioException catch (retryErr) {
      return handler.next(retryErr);
    }
  }

  /// Xato javobidan `code` / `message` (yo'q bo'lsa null).
  static ({String? code, String? message}) _errorBody(dynamic data) {
    if (data is String && data.trim().startsWith('{')) {
      try {
        data = json.decode(data);
      } catch (_) {}
    }
    if (data is Map) {
      return (
        code: data['code']?.toString(),
        message: data['message']?.toString(),
      );
    }
    return (code: null, message: null);
  }

  // ── Shared refresh logic ─────────────────────────────────────────────────
  /// Refresh natijasi: [success] — yangi tokenlar saqlandi; [rejected] —
  /// server refresh tokenni rad etdi (401/403, token yo'q) → login;
  /// [transient] — tarmoq/server xatosi → sessiya SAQLANADI, keyin qayta uriniladi.
  ///
  /// Single-flight: bir vaqtda faqat BITTA `/auth/refresh` so'rovi ketadi,
  /// parallel chaqiruvlar shu Future'ni kutadi (refresh token bir martalik —
  /// ikkinchi so'rov 401 olardi).
  Future<_RefreshResult> _tryRefresh() {
    final inFlight = _refreshCompleter;
    if (inFlight != null) return inFlight.future;
    final completer = Completer<_RefreshResult>();
    _refreshCompleter = completer;
    _lastRejectionCode = null;
    _lastRejectionMessage = null;
    _doRefresh()
        .then(completer.complete)
        .catchError((Object e) {
          debugPrint('❌ Refresh unexpected error: $e');
          completer.complete(_RefreshResult.transient);
        })
        .whenComplete(() => _refreshCompleter = null);
    return completer.future;
  }

  Future<_RefreshResult> _doRefresh() async {
    try {
      final refreshToken = _authService.getRefreshToken();

      if (refreshToken == null || refreshToken.isEmpty) {
        debugPrint('🔑 No refresh token stored — forcing login');
        return _RefreshResult.rejected;
      }

      debugPrint('🔄 Attempting token refresh...');

      String locale = 'uz';
      try {
        final prefs = await SharedPreferences.getInstance();
        locale = prefs.getString('locale') ?? 'uz';
      } catch (_) {}

      final refreshDio = Dio(
        BaseOptions(
          baseUrl: _dio.options.baseUrl,
          connectTimeout: const Duration(seconds: 15),
          receiveTimeout: const Duration(seconds: 15),
          headers: {'x-lang': locale},
        ),
      );

      final response = await refreshDio.post(
        '/api/v1/auth/refresh',
        data: {'refreshToken': refreshToken},
      );

      debugPrint('🔄 Refresh response status: ${response.statusCode}');

      if (response.statusCode == 200 || response.statusCode == 201) {
        final responseData = response.data as Map<String, dynamic>;
        final data =
            responseData['data'] as Map<String, dynamic>? ?? responseData;

        // Try reading nested tokens object first, then fallback to direct properties
        final tokens = data['tokens'] as Map<String, dynamic>?;
        final newAccessToken =
            (tokens != null ? tokens['accessToken'] : data['accessToken'])
                as String?;
        final newRefreshToken =
            (tokens != null ? tokens['refreshToken'] : data['refreshToken'])
                as String?;

        if (newAccessToken != null && newRefreshToken != null) {
          // Refresh token bir martalik: YANGISINI birinchi bo'lib saqlaymiz.
          await _authService.saveRefreshToken(newRefreshToken);
          await _authService.saveAccessToken(newAccessToken);
          debugPrint('✅ Tokens refreshed successfully');
          return _RefreshResult.success;
        }

        // 200 kelib tokenlar yo'q — backend nosozligi, foydalanuvchining aybi
        // emas: sessiyani saqlaymiz.
        debugPrint('❌ Refresh response missing tokens: $data');
        return _RefreshResult.transient;
      }

      debugPrint('❌ Refresh failed with status: ${response.statusCode}');
      return _classify(response.statusCode);
    } on DioException catch (e) {
      debugPrint(
        '❌ Refresh DioException: ${e.response?.statusCode} — ${e.response?.data}',
      );
      final body = _errorBody(e.response?.data);
      _lastRejectionCode = body.code;
      _lastRejectionMessage = body.message;
      // Javob yo'q (timeout, ulanish yo'q) → transient; javob bor → kodiga qarab.
      return _classify(e.response?.statusCode);
    }
  }

  /// Faqat 400/401/403 — "token yaroqsiz" degani; qolgan hamma narsa (javob
  /// yo'q, 5xx, 429) vaqtinchalik.
  static _RefreshResult _classify(int? status) {
    if (status == 400 || status == 401 || status == 403) {
      return _RefreshResult.rejected;
    }
    return _RefreshResult.transient;
  }

  static const _authRetriedKey = '_authRetried';

  /// Oxirgi majburiy logout vaqti: bir vaqtda kutib turgan bir nechta so'rov
  /// (sovuq start'da ~7 ta) har biri logout qilib, bir nechta "Sessiya
  /// tugadi" xabari chiqarmasin.
  DateTime? _lastLogoutAt;

  void _handleLogout({String? message, String? code}) {
    final now = DateTime.now();
    final last = _lastLogoutAt;
    if (last != null && now.difference(last) < const Duration(seconds: 5)) {
      return;
    }
    _lastLogoutAt = now;
    AudioPlayerService.instance.stop();
    _authService.clearAuthData();
    // Oddiy logout (AuthBloc) bilan bir xil keshlar: kesh kaliti
    // foydalanuvchiga bog'liq emas — tozalanmasa, keyin boshqa akkaunt bilan
    // kirilganda oldingi foydalanuvchining `/users/me`, kutubxona, xaridlari
    // TTL davomida keshdan ko'rinardi.
    final httpCache = _httpCache;
    if (httpCache != null) unawaited(httpCache.clear());
    if (sl.isRegistered<BlocCache>()) unawaited(sl<BlocCache>().clear());
    BookAccessCache.instance.clear();
    DecryptedContentCache.instance.clear();
    EpubTextExtractor.clearCache();
    GamificationRepository.instance.clear();
    unawaited(ActivityOfflineQueue.wipe());
    unawaited(ProgressReporter.clearLocal());
    debugPrint('🔒 Session expired (code: $code) — redirecting to login');
    final routeState = AppRouter.instance.routerDelegate.currentConfiguration;
    final location = routeState.uri.toString();
    if (location != AppRoutes.splash &&
        location != AppRoutes.onboarding &&
        location != AppRoutes.signUp &&
        location != AppRoutes.login &&
        location != AppRoutes.verifyCode) {
      AppRouter.instance.go(AppRoutes.signUp);
    }

    // Foydalanuvchiga sababni ko'rsatish: SESSION_REPLACED — serverning (x-lang
    // tilidagi) xabari; qolgan hamma holat — umumiy "Sessiya tugadi".
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final context = AppRouter.rootNavigatorKey.currentContext;
      if (context != null) {
        final toastMsg = code == 'SESSION_REPLACED'
            ? (message != null && message.isNotEmpty
                  ? message
                  : LocaleKeys.errors_session_replaced.tr())
            : LocaleKeys.errors_session_expired.tr();
        AppToast.showWarning(context, message: toastMsg);
      }
    });
  }
}

enum _RefreshResult { success, rejected, transient }
