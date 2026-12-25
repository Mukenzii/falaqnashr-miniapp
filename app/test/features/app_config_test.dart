import 'dart:io';

import 'package:falaq_nashr/core/storage/bloc_cache.dart';
import 'package:falaq_nashr/features/app_config/data/app_config_data_source.dart';
import 'package:falaq_nashr/features/app_config/domain/app_config.dart';
import 'package:falaq_nashr/features/app_config/domain/app_config_service.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive_flutter/hive_flutter.dart';

/// Staging javobidan qisqartirilgan namuna (2026-10-30): `featureFlags`
/// bloki umuman yo'q, `configVersion: 0`.
Map<String, dynamic> _liveLike() => {
      'configVersion': 0,
      'gamification': {'timezone': 'Asia/Tashkent', 'dayBoundaryTime': '03:00'},
      'goal': {'options': []},
      'levels': [
        {'code': 'HAVASKOR', 'number': 1},
      ],
      'unknownBlock': {'x': 1},
      'regions': [
        {
          'code': 'UZ-TK',
          'name': {
            'uz': 'Toshkent shahri',
            'uz-Cyrl': 'Тошкент шаҳри',
            'ru': 'Город Ташкент',
            'en': 'Tashkent City',
          },
        },
        {
          'code': 'UZ-SA',
          'name': {'uz': 'Samarqand'},
        },
        {'name': {'uz': 'kodsiz — tashlanadi'}},
        'buzuq',
      ],
    };

class _FakeRemote implements AppConfigRemoteDataSource {
  _FakeRemote(this.responses);
  final List<AppConfigFetch Function(String? etag)> responses;
  final sentEtags = <String?>[];

  @override
  Future<AppConfigFetch> fetch({String? etag}) async {
    sentEtags.add(etag);
    return responses.removeAt(0)(etag);
  }
}

void main() {
  group('AppConfig.fromJson', () {
    test("featureFlags yo'q — standartlar (bugungi xulq-atvor)", () {
      final c = AppConfig.fromJson(_liveLike());
      expect(c.configVersion, 0);
      expect(c.featureFlags, isEmpty);
      expect(c.flag('gamification.enabled'), isTrue);
      expect(c.flag('gamification.wrapped'), isFalse);
      expect(c.flag('book.formatSync'), isFalse);
      expect(c.flag('noma.lum'), isTrue);
      expect(c.flag('noma.lum', fallback: false), isFalse);
      expect(c.showAchievementsTab, isTrue);
      expect(c.section('gamification')?['timezone'], 'Asia/Tashkent');
      expect(c.list('levels'), hasLength(1));
      expect(c.section('levels'), isNull);
    });

    test('server flaglari standartdan ustun; bool bo\'lmaganlar e\'tiborsiz', () {
      final c = AppConfig.fromJson({
        'configVersion': '7',
        'featureFlags': {
          'navigation.achievementsTab': false,
          'gamification.wrapped': true,
          'gamification.enabled': 'false',
        },
      });
      expect(c.configVersion, 7);
      expect(c.flag('gamification.wrapped'), isTrue);
      expect(c.flag('gamification.enabled'), isTrue);
      expect(c.showAchievementsTab, isFalse);

      final g = AppConfig.fromJson({
        'featureFlags': {'gamification.enabled': false},
      });
      expect(g.showAchievementsTab, isFalse);
    });

    test('viloyatlar: buzuq elementlar tashlanadi, nom tilga qarab', () {
      final c = AppConfig.fromJson(_liveLike());
      expect(c.regions.map((r) => r.code), ['UZ-TK', 'UZ-SA']);
      expect(c.regionName('UZ-TK', const Locale('ru')), 'Город Ташкент');
      expect(c.regionName('UZ-TK', const Locale('en')), 'Tashkent City');
      expect(c.regionName('UZ-TK', const Locale('uz')), 'Toshkent shahri');
      // Tarjima yo'q → uz.
      expect(c.regionName('UZ-SA', const Locale('ru')), 'Samarqand');
      expect(c.regionName('UZ-XX', const Locale('uz')), isNull);
      expect(c.regionName(null, const Locale('uz')), isNull);
    });

    test("bo'sh/noto'g'ri tana — bo'sh konfiguratsiya", () {
      final c = AppConfig.fromJson({'featureFlags': [], 'regions': {}});
      expect(c.regions, isEmpty);
      expect(c.showAchievementsTab, isTrue);
    });
  });

  group('AppConfigService', () {
    late Directory dir;
    late BlocCache cache;

    setUp(() async {
      dir = await Directory.systemTemp.createTemp('app_config_test');
      Hive.init(dir.path);
      cache = BlocCache();
      await cache.init();
    });

    tearDown(() async {
      await Hive.deleteFromDisk();
      await dir.delete(recursive: true);
    });

    test('yuklash → kesh → ETag bilan 304 → tinglovchi chaqirilmaydi', () async {
      final remote = _FakeRemote([
        (_) => AppConfigFetch.fresh(data: _liveLike(), etag: 'W/"cfg-0"'),
        (_) => const AppConfigFetch.notModified(),
      ]);
      final service = AppConfigService(remote: remote, cache: cache);
      addTearDown(service.dispose);

      var notified = 0;
      service.config.addListener(() => notified++);

      await service.refresh(force: true);
      expect(notified, 1);
      expect(AppConfigService.current.regions, hasLength(2));
      expect(remote.sentEtags.single, isNull);

      // Oraliq ichida — so'rov ketmaydi.
      await service.refresh();
      expect(remote.sentEtags, hasLength(1));

      await service.refresh(force: true);
      expect(remote.sentEtags.last, 'W/"cfg-0"');
      expect(notified, 1);

      // Yangi servis diskdan o'qiydi (tarmoqsiz).
      final restored = AppConfigService(
        remote: _FakeRemote([]),
        cache: cache,
      )..loadCached();
      addTearDown(restored.dispose);
      expect(restored.config.value.regions.map((r) => r.code),
          ['UZ-TK', 'UZ-SA']);
    });

    test('tarmoq xatosi — joriy qiymat saqlanadi, xato tashlanmaydi', () async {
      final remote = _FakeRemote([(_) => throw Exception('offline')]);
      final service = AppConfigService(remote: remote, cache: cache);
      addTearDown(service.dispose);
      await service.refresh(force: true);
      expect(service.config.value.regions, isEmpty);
      expect(AppConfigService.flag('navigation.achievementsTab'), isTrue);
    });
  });
}
