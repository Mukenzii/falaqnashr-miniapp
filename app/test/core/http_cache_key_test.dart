import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:falaq_nashr/core/network/cache_interceptor.dart';
import 'package:falaq_nashr/core/network/http_cache.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive_flutter/hive_flutter.dart';

/// Har so'rovga `{lang, n}` qaytaradigan soxta adapter (n — so'rovlar soni).
class _EchoAdapter implements HttpClientAdapter {
  int calls = 0;

  /// So'rov "tarmoqda" turganda bajariladi (masalan parallel PUT).
  Future<void> Function()? during;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    calls++;
    await during?.call();
    return ResponseBody.fromString(
      jsonEncode({'lang': options.headers['x-lang'], 'n': calls}),
      200,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  late Directory dir;

  setUp(() async {
    dir = await Directory.systemTemp.createTemp('http_cache_key_test');
    Hive.init(dir.path);
  });

  tearDown(() async {
    await Hive.deleteFromDisk();
    await dir.delete(recursive: true);
  });

  test(
    'kesh kaliti tilni hisobga oladi, prefiks invalidatsiyasi saqlanadi',
    () {
      final uz = HttpCache.keyFor('/api/v1/books', {'page': 1}, lang: 'uz');
      final ru = HttpCache.keyFor('/api/v1/books', {'page': 1}, lang: 'ru');
      expect(uz, isNot(ru));
      expect(uz.startsWith('/api/v1/books'), isTrue);
      expect(
        HttpCache.keyFor('/api/v1/library', null, lang: 'en'),
        '/api/v1/library#lang=en',
      );
      expect(HttpCache.keyFor('/api/v1/library', null), '/api/v1/library');
    },
  );

  test("so'rov paytida invalidatsiya qilingan kalit aniqlanadi", () async {
    final cache = HttpCache();
    await cache.init();
    final gen = cache.generation;
    expect(
      cache.invalidatedSince('/api/v1/library/continue#lang=uz', gen),
      isFalse,
    );
    await cache.invalidatePrefixes(['/api/v1/books']);
    expect(
      cache.invalidatedSince('/api/v1/library/continue#lang=uz', gen),
      isFalse,
    );
    await cache.invalidatePrefixes(['/api/v1/library']);
    expect(
      cache.invalidatedSince('/api/v1/library/continue#lang=uz', gen),
      isTrue,
    );
  });

  test("bir tildagi javob boshqa tilda keshdan berilmaydi", () async {
    final cache = HttpCache();
    await cache.init();
    var lang = 'uz';
    final adapter = _EchoAdapter();
    final dio = Dio(BaseOptions(baseUrl: 'https://example.test'))
      ..httpClientAdapter = adapter
      ..interceptors.add(CacheInterceptor(cache, langOf: () async => lang))
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (o, h) {
            o.headers['x-lang'] = lang;
            h.next(o);
          },
        ),
      );

    final a = await dio.get('/api/v1/books/new');
    final b = await dio.get('/api/v1/books/new');
    expect(a.data['lang'], 'uz');
    expect(b.data['n'], 1, reason: 'ikkinchisi keshdan');

    lang = 'ru';
    final c = await dio.get('/api/v1/books/new');
    expect(c.data['lang'], 'ru');
    expect(adapter.calls, 2);
  });

  test("so'rov paytida invalidatsiya bo'lsa eski javob keshlanmaydi", () async {
    final cache = HttpCache();
    await cache.init();
    final adapter = _EchoAdapter();
    final dio = Dio(BaseOptions(baseUrl: 'https://example.test'))
      ..httpClientAdapter = adapter
      ..interceptors.add(CacheInterceptor(cache, langOf: () async => 'uz'));

    adapter.during = () => cache.invalidatePrefixes(['/api/v1/library']);
    await dio.get('/api/v1/library/continue');
    adapter.during = null;
    final second = await dio.get('/api/v1/library/continue');
    expect(second.data['n'], 2, reason: 'birinchi javob keshga yozilmagan');
  });
}
