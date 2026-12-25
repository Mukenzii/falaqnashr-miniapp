import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'http_cache.dart';

/// GET javoblarini diskda keshlaydi va bir xil so'rovlarni birlashtiradi.
///
/// Ikki xil isrofni yo'q qiladi:
///  1. **Takroriy so'rov** — kesh TTL ichida bo'lsa tarmoqqa umuman chiqilmaydi
///     (masalan har sovuq ishga tushishda bosh sahifa qayta yuklanmaydi).
///  2. **Parallel dublikat** — bir vaqtda ketayotgan aynan bir xil GET
///     (masalan Asosiy va Do'kon ikkalasi ham `/books?page=1&limit=20` so'raydi)
///     bitta tarmoq chaqiruviga birlashtiriladi.
///
/// `AuthInterceptor`dan oldin qo'yiladi — kesh tegganda token tekshiruvi va
/// SharedPreferences o'qish ham o'tkazib yuboriladi.
class CacheInterceptor extends Interceptor {
  final HttpCache cache;

  /// Hozir tarmoqda ketayotgan GET'lar: kesh kaliti → tugashini kutuvchi future.
  final Map<String, Completer<void>> _inFlight = {};

  static const String _keyExtra = '_cacheKey';
  static const String _genExtra = '_cacheGen';
  static const String _langExtra = '_cacheLang';

  /// So'rov tili (`x-lang`). `AuthInterceptor` header'ni keshdan KEYIN
  /// qo'yadi, shuning uchun til shu yerda alohida o'qiladi (bir xil manba —
  /// SharedPreferences `locale`).
  final Future<String> Function() langOf;

  CacheInterceptor(this.cache, {Future<String> Function()? langOf})
    : langOf = langOf ?? _prefsLang;

  static Future<String> _prefsLang() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      return prefs.getString('locale') ?? 'uz';
    } catch (_) {
      return 'uz';
    }
  }

  @override
  void onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    final method = options.method.toUpperCase();
    if (method != 'GET') return handler.next(options);

    final ttl = CachePolicy.ttlFor(options.path, options.queryParameters);
    if (ttl == null) return handler.next(options);

    final lang = await langOf();
    final key = HttpCache.keyFor(
      options.path,
      options.queryParameters,
      lang: lang,
    );

    // 0) `HttpCache.allowStale` ichida — eskirgan nusxa ham darhol beriladi
    //    (chaqiruvchi keyin oddiy so'rov bilan yangilaydi).
    if (HttpCache.staleAllowed) {
      final any = cache.readAny(key);
      if (any != null) {
        debugPrint('💾 cache STALE $key');
        return handler.resolve(_responseFrom(options, any));
      }
    }

    // 1) Kesh yangi bo'lsa — tarmoqqa chiqmaymiz.
    final cached = cache.read(key, ttl);
    if (cached != null) {
      debugPrint('💾 cache HIT  $key');
      return handler.resolve(_responseFrom(options, cached));
    }

    // 2) Aynan shu so'rov allaqachon ketayotgan bo'lsa — uni kutamiz va
    //    natijasini keshdan o'qiymiz (ikkinchi tarmoq chaqiruvi qilinmaydi).
    final pending = _inFlight[key];
    if (pending != null) {
      debugPrint('🔗 cache JOIN $key');
      // Timeout — qandaydir sabab bilan birinchi so'rov yakunlanmay qolsa,
      // kutayotganlar abadiy osilib qolmasin (tarmoq timeout'idan biroz uzun).
      await pending.future.timeout(
        const Duration(seconds: 35),
        onTimeout: () => _inFlight.remove(key),
      );
      final afterWait = cache.read(key, ttl);
      if (afterWait != null) {
        return handler.resolve(_responseFrom(options, afterWait));
      }
      // Birinchi so'rov muvaffaqiyatsiz tugagan — o'zimiz urinib ko'ramiz.
      return handler.next(options);
    }

    debugPrint('🌐 cache MISS $key');
    _inFlight[key] = Completer<void>();
    options.extra[_keyExtra] = key;
    options.extra[_genExtra] = cache.generation;
    options.extra[_langExtra] = lang;
    return handler.next(options);
  }

  @override
  void onResponse(Response response, ResponseInterceptorHandler handler) async {
    final options = response.requestOptions;
    final method = options.method.toUpperCase();
    final status = response.statusCode ?? 0;
    final isOk = status >= 200 && status < 300;

    if (method == 'GET') {
      final key = options.extra[_keyExtra] as String?;
      final gen = options.extra[_genExtra] as int?;
      // Haqiqatda yuborilgan til kalitdagidan farq qilsa (til shu orada
      // almashgan) — javob boshqa tildagi kalitga yozilmaydi.
      final sentLang = options.headers['x-lang'];
      final sameLang =
          sentLang == null || sentLang == options.extra[_langExtra];
      final fresh = gen == null || !cache.invalidatedSince(key ?? '', gen);
      if (key != null && isOk && response.data != null && sameLang && fresh) {
        await cache.write(key, response.data);
      } else if (key != null && isOk && !fresh) {
        debugPrint("🧹 cache SKIP $key (so'rov paytida invalidatsiya)");
      }
      _release(key);
    } else if (isOk) {
      // Mutatsiya — bog'liq GET keshlarini eskirtiramiz.
      final stale = CachePolicy.invalidatedBy(options.path);
      if (stale.isNotEmpty) {
        debugPrint('🧹 cache INVALIDATE ${stale.join(", ")} (${options.path})');
        await cache.invalidatePrefixes(stale);
      }
    }

    return handler.next(response);
  }

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    _release(err.requestOptions.extra[_keyExtra] as String?);
    return handler.next(err);
  }

  /// Kutayotgan dublikat so'rovlarni uyg'otadi.
  void _release(String? key) {
    if (key == null) return;
    final completer = _inFlight.remove(key);
    if (completer != null && !completer.isCompleted) completer.complete();
  }

  Response _responseFrom(RequestOptions options, dynamic data) => Response(
    requestOptions: options,
    data: data,
    statusCode: 200,
    extra: {'fromCache': true},
  );
}
