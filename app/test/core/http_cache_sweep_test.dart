import 'dart:io';

import 'package:falaq_nashr/core/network/http_cache.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive_flutter/hive_flutter.dart';

void main() {
  late Directory dir;

  setUp(() async {
    dir = await Directory.systemTemp.createTemp('http_cache_test');
    Hive.init(dir.path);
  });

  tearDown(() async {
    await Hive.deleteFromDisk();
    await dir.delete(recursive: true);
  });

  test("eskirgan va chegaradan ortiq yozuvlar o'chiriladi", () async {
    final cache = HttpCache();
    await cache.init();
    final box = Hive.box('http_cache_v1');
    final now = DateTime.now();

    // 300 ta yangi yozuv (har biri 1 soniya farq bilan) + 5 ta eskirgan.
    for (var i = 0; i < 300; i++) {
      await box.put('fresh_$i', {
        'savedAt': now.subtract(Duration(seconds: 300 - i)).toIso8601String(),
        'body': '{}',
      });
    }
    for (var i = 0; i < 5; i++) {
      await box.put('old_$i', {
        'savedAt': now.subtract(const Duration(days: 3)).toIso8601String(),
        'body': '{}',
      });
    }
    await box.put('broken', 'not-a-map');

    await cache.sweep();

    expect(box.length, 250);
    expect(box.keys.where((k) => '$k'.startsWith('old_')), isEmpty);
    expect(box.containsKey('broken'), isFalse);
    // Eng yangilari qoladi, eng eskilari (fresh_0..49) ketadi.
    expect(box.containsKey('fresh_299'), isTrue);
    expect(box.containsKey('fresh_0'), isFalse);
  });
}
