import 'dart:io';

import 'package:dio/dio.dart';
import 'package:falaq_nashr/core/network/cache_interceptor.dart';
import 'package:falaq_nashr/core/network/http_cache.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive_flutter/hive_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Tarmoq o'rniga: har so'rovni sanaydi va "yangi" javob qaytaradi.
class _Net extends Interceptor {
  int calls = 0;

  @override
  void onRequest(RequestOptions o, RequestInterceptorHandler h) {
    calls++;
    h.resolve(
      Response(requestOptions: o, statusCode: 200, data: {'v': 'yangi'}),
    );
  }
}

void main() {
  late Directory dir;
  late HttpCache cache;
  late Dio dio;
  late _Net net;
  const path = '/api/v1/library';

  setUp(() async {
    SharedPreferences.setMockInitialValues({'locale': 'uz'});
    dir = await Directory.systemTemp.createTemp('http_cache_stale');
    Hive.init(dir.path);
    cache = HttpCache();
    await cache.init();
    net = _Net();
    dio = Dio()
      ..interceptors.add(CacheInterceptor(cache))
      ..interceptors.add(net);
    // Kutubxona TTL 5 daq — 2 soat oldin yozilgan nusxa eskirgan.
    final key = HttpCache.keyFor(path, const {}, lang: 'uz');
    await Hive.box('http_cache_v1').put(key, {
      'savedAt': DateTime.now()
          .subtract(const Duration(hours: 2))
          .toIso8601String(),
      'body': '{"v":"eski"}',
    });
  });

  tearDown(() async {
    await Hive.deleteFromDisk();
    await dir.delete(recursive: true);
  });

  test("allowStale ichida eskirgan nusxa darhol beriladi, tarmoqsiz", () async {
    final r = await HttpCache.allowStale(() => dio.get(path));
    expect(r.data, {'v': 'eski'});
    expect(net.calls, 0);

    // Keyingi oddiy so'rov — tarmoqdan yangilaydi.
    final fresh = await dio.get(path);
    expect(fresh.data, {'v': 'yangi'});
    expect(net.calls, 1);
  });

  test("oddiy so'rov eskirgan nusxani bermaydi", () async {
    final r = await dio.get(path);
    expect(r.data, {'v': 'yangi'});
    expect(net.calls, 1);
  });

  test("bekor qilingan (invalidate) yozuv eski nusxa sifatida ham berilmaydi",
      () async {
    await cache.invalidatePrefixes([path]);
    final r = await HttpCache.allowStale(() => dio.get(path));
    expect(r.data, {'v': 'yangi'});
    expect(net.calls, 1);
  });
}
