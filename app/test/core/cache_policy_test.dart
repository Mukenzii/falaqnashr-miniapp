import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:falaq_nashr/core/network/cache_interceptor.dart';
import 'package:falaq_nashr/core/network/http_cache.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive_flutter/hive_flutter.dart';

/// Har so'rovga `{n}` qaytaradigan soxta adapter (n — tarmoq so'rovlari soni).
class _CountingAdapter implements HttpClientAdapter {
  int calls = 0;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    calls++;
    // Parallel so'rovlar birlashishi uchun javob biroz kechikadi.
    await Future<void>.delayed(const Duration(milliseconds: 20));
    return ResponseBody.fromString(
      jsonEncode({'n': calls}),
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
  group('CachePolicy.ttlFor', () {
    test('sharhlar ro\'yxati/taqsimoti qisqa TTL, o\'z sharhi jonli', () {
      expect(
        CachePolicy.ttlFor('/api/v1/books/abc/reviews', {'page': 1}),
        const Duration(minutes: 2),
      );
      expect(
        CachePolicy.ttlFor('/api/v1/books/abc/reviews/summary', null),
        const Duration(minutes: 2),
      );
      expect(CachePolicy.ttlFor('/api/v1/books/abc/reviews/my', null), isNull);
    });

    test('obuna holati va tariflar keshlanadi, amallar yo\'q', () {
      expect(
        CachePolicy.ttlFor('/api/v1/subscriptions/me', null),
        const Duration(minutes: 1),
      );
      expect(
        CachePolicy.ttlFor('/api/v1/subscriptions/plans', null),
        const Duration(minutes: 10),
      );
      expect(CachePolicy.ttlFor('/api/v1/subscriptions/restore', null), isNull);
    });

    test('progress, kontent, qidiruv keshlanmaydi', () {
      expect(CachePolicy.ttlFor('/api/v1/books/abc/progress', null), isNull);
      expect(CachePolicy.ttlFor('/api/v1/books/abc/preview', null), isNull);
      expect(CachePolicy.ttlFor('/api/v1/search', {'q': 'x'}), isNull);
      expect(
        CachePolicy.ttlFor('/api/v1/books', {'search': 'x', 'page': 1}),
        isNull,
      );
    });
  });

  group('CachePolicy.invalidatedBy', () {
    test('sharh yozish kitob (va sharhlar) keshini eskirtiradi', () {
      final stale = CachePolicy.invalidatedBy('/api/v1/books/abc/reviews/my');
      expect(
        stale.any(
          HttpCache.keyFor('/api/v1/books/abc/reviews', {
            'page': 1,
          }, lang: 'uz').startsWith,
        ),
        isTrue,
      );
    });

    test('kirish shaxsiy keshlarni eskirtiradi, refresh — yo\'q', () {
      final stale = CachePolicy.invalidatedBy('/api/v1/auth/otp/verify');
      for (final path in [
        '/api/v1/books/abc',
        '/api/v1/library/counts',
        '/api/v1/subscriptions/me',
        '/api/v1/users/me',
      ]) {
        expect(stale.any(path.startsWith), isTrue, reason: path);
      }
      expect(CachePolicy.invalidatedBy('/api/v1/auth/refresh'), isEmpty);
    });

    test('obuna/xarid mutatsiyasi obuna holatini eskirtiradi', () {
      expect(
        CachePolicy.invalidatedBy('/api/v1/subscriptions/restore'),
        contains('/api/v1/subscriptions/me'),
      );
      expect(
        CachePolicy.invalidatedBy('/api/v1/purchases'),
        contains('/api/v1/subscriptions/me'),
      );
    });
  });

  group('CacheInterceptor', () {
    late Directory dir;
    late HttpCache cache;
    late _CountingAdapter adapter;
    late Dio dio;

    setUp(() async {
      dir = await Directory.systemTemp.createTemp('cache_policy_test');
      Hive.init(dir.path);
      cache = HttpCache();
      await cache.init();
      adapter = _CountingAdapter();
      dio = Dio(BaseOptions(baseUrl: 'https://example.test'))
        ..httpClientAdapter = adapter
        ..interceptors.add(CacheInterceptor(cache, langOf: () async => 'uz'));
    });

    tearDown(() async {
      await Hive.deleteFromDisk();
      await dir.delete(recursive: true);
    });

    test('parallel bir xil GET bitta tarmoq so\'roviga birlashadi', () async {
      final results = await Future.wait([
        dio.get('/api/v1/subscriptions/me'),
        dio.get('/api/v1/subscriptions/me'),
      ]);
      expect(adapter.calls, 1);
      expect(results.map((r) => r.data['n']), everyElement(1));
    });

    test('kitob sahifasi qayta ochilganda sharhlar keshdan', () async {
      await dio.get('/api/v1/books/abc/reviews', queryParameters: {'page': 1});
      await dio.get('/api/v1/books/abc/reviews', queryParameters: {'page': 1});
      expect(adapter.calls, 1);
    });

    test('sharh yuborilgach sharhlar qayta so\'raladi', () async {
      await dio.get('/api/v1/books/abc/reviews', queryParameters: {'page': 1});
      await dio.post('/api/v1/books/abc/reviews/my', data: {'rating': 5});
      final after = await dio.get(
        '/api/v1/books/abc/reviews',
        queryParameters: {'page': 1},
      );
      // GET + POST + GET.
      expect(adapter.calls, 3);
      expect(after.data['n'], 3);
    });
  });
}
