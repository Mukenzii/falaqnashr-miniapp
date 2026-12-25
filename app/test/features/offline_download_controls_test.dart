import 'dart:async';
import 'dart:io';

import 'package:falaq_nashr/core/services/device_crypto_service.dart';
import 'package:falaq_nashr/core/storage/auth_hive_service.dart';
import 'package:falaq_nashr/features/content/data/datasources/content_remote_datasource.dart';
import 'package:falaq_nashr/features/content/data/models/content_keys_model.dart';
import 'package:falaq_nashr/features/content/domain/content_service.dart';
import 'package:falaq_nashr/features/content/domain/offline_download_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive/hive.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';
import 'package:plugin_platform_interface/plugin_platform_interface.dart';

/// "Barchasini yuklash" navbatida bobni to'xtatib turish va bekor qilish.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late Directory tmp;
  late _FakeRemote remote;
  late OfflineDownloadService service;
  const fmt = ContentFormat.audio;
  String key(int order) =>
      OfflineDownloadService.chapterProgressKey('b1', fmt, order);
  File part(int order) =>
      File('${tmp.path}/offline_content/b1_AUDIO_ch_$order.enc.part');

  setUp(() async {
    tmp = await Directory.systemTemp.createTemp('falaq_dl_controls');
    PathProviderPlatform.instance = _FakePathProvider(tmp.path);
    Hive.init('${tmp.path}/hive');
    remote = _FakeRemote();
    service = OfflineDownloadService(
      remoteDataSource: remote,
      cryptoService: _FakeCrypto(),
      authHiveService: _FakeAuth(),
    );
    await service.init();
  });

  tearDown(() async {
    await Hive.close();
    await tmp.delete(recursive: true);
  });

  Future<dynamic> startAll() =>
      service.download(bookId: 'b1', format: fmt, title: 'Kitob');

  test(
    'yuklanayotgan bob pauza → .part qoladi, keyingilar davom etadi',
    () async {
      remote.block = {2};
      final run = startAll();
      await remote.started(2);
      expect(service.queuedChaptersNotifier.value, {key(3)});

      service.pauseChapter('b1', fmt, 2);
      final res = await run;

      expect(res.isRight(), isTrue);
      expect(service.isChapterDownloaded('b1', fmt, 1), isTrue);
      expect(service.isChapterDownloaded('b1', fmt, 2), isFalse);
      expect(service.isChapterDownloaded('b1', fmt, 3), isTrue);
      expect(
        part(2).existsSync(),
        isTrue,
        reason: 'pauza chala faylni saqlaydi',
      );
      expect(service.pausedChaptersNotifier.value, {key(2)});
      expect(service.queuedChaptersNotifier.value, isEmpty);
    },
  );

  test(
    'navbatdagi bob bekor → yuklanmaydi; faol bob bekor → .part o\'chadi',
    () async {
      remote.block = {1};
      final run = startAll();
      await remote.started(1);

      await service.cancelChapter('b1', fmt, 3); // navbatda
      await service.cancelChapter('b1', fmt, 1); // yuklanmoqda
      await run;

      expect(service.isChapterDownloaded('b1', fmt, 1), isFalse);
      expect(service.isChapterDownloaded('b1', fmt, 2), isTrue);
      expect(service.isChapterDownloaded('b1', fmt, 3), isFalse);
      expect(remote.requested, isNot(contains(3)));
      expect(
        part(1).existsSync(),
        isFalse,
        reason: 'bekor qilish chala faylni o\'chiradi',
      );
      expect(service.pausedChaptersNotifier.value, isEmpty);
    },
  );

  test('hammasi to\'xtatildi → stoppedCode (xato toast chiqmaydi)', () async {
    remote.block = {1};
    final run = startAll();
    await remote.started(1);
    service.pauseAll('b1', fmt, [1, 2, 3]);

    final res = await run;
    final failure = res.fold((f) => f, (_) => null);
    expect(failure, isNotNull);
    expect(OfflineDownloadService.isStopped(failure!), isTrue);
    expect(service.pausedChaptersNotifier.value, {key(1), key(2), key(3)});
  });

  test(
    'qayta "Barchasini yuklash" — faqat qolganini oladi, pauzani yechadi',
    () async {
      remote.block = {2};
      final first = startAll();
      await remote.started(2);
      service.pauseChapter('b1', fmt, 2);
      await first;

      remote
        ..block = {}
        ..requested.clear();
      final res = await startAll();

      expect(res.isRight(), isTrue);
      expect(remote.requested, [2], reason: '1 va 3 qayta yuklanmaydi');
      for (final o in [1, 2, 3]) {
        expect(service.isChapterDownloaded('b1', fmt, o), isTrue);
      }
      expect(service.pausedChaptersNotifier.value, isEmpty);
    },
  );

  ChapterModel ch(int o) => ChapterModel(
    order: o,
    url: 'https://cdn.test/ch$o',
    wrappedKey: 'wk$o',
    iv: '00' * 16,
    mime: 'audio/mpeg',
  );

  test(
    'navbat ishlayotganda alohida yuklangan bob yozuvdan o\'chmaydi',
    () async {
      remote.block = {1};
      final all = startAll();
      await remote.started(1);
      service.pauseChapter('b1', fmt, 3); // navbatdagi bob → pauza
      final single = await service.downloadSingleChapter(
        bookId: 'b1',
        format: fmt,
        chapter: ch(3),
        title: 'Kitob',
        totalChapters: 3,
      );
      expect(single.isRight(), isTrue);
      remote.block = {};
      await all;
      expect(service.entry('b1', fmt)!.chapters.map((c) => c.order), [1, 2, 3]);
      expect(service.entry('b1', fmt)!.isFullyDownloaded, isTrue);
    },
  );

  test('alohida yuklanayotgan bob navbatga ikkinchi marta olinmaydi', () async {
    remote.block = {2};
    final single = service.downloadSingleChapter(
      bookId: 'b1',
      format: fmt,
      chapter: ch(2),
      title: 'Kitob',
      totalChapters: 3,
    );
    await remote.started(2);
    final all = startAll();
    await Future<void>.delayed(const Duration(milliseconds: 50));
    expect(remote.requested.where((o) => o == 2).length, 1);
    remote.block = {};
    await single;
    await all;
    for (final o in [1, 2, 3]) {
      expect(service.isChapterDownloaded('b1', fmt, o), isTrue);
    }
  });

  test(
    'muddati o\'tgan yozuvga bob yuklansa — yangi yozuv boshlanadi',
    () async {
      await service.downloadSingleChapter(
        bookId: 'b1',
        format: fmt,
        chapter: ch(1),
        title: 'Kitob',
        totalChapters: 3,
      );
      final box = Hive.box(OfflineDownloadService.boxName);
      final e = service.entry('b1', fmt)!;
      await box.put(
        e.key,
        e.toMap()
          ..['expiresAt'] = DateTime.now()
              .subtract(const Duration(days: 1))
              .toIso8601String(),
      );
      expect(service.entry('b1', fmt)!.isExpired, isTrue);

      final r = await service.downloadSingleChapter(
        bookId: 'b1',
        format: fmt,
        chapter: ch(2),
        title: 'Kitob',
        totalChapters: 3,
      );
      expect(r.isRight(), isTrue);
      final fresh = service.entry('b1', fmt)!;
      expect(fresh.isExpired, isFalse);
      expect(fresh.chapters.map((c) => c.order), [2]);
      expect(
        File('${tmp.path}/offline_content/b1_AUDIO_ch_1.enc').existsSync(),
        isFalse,
        reason: 'eski (muddati o\'tgan) bob fayli o\'chiriladi',
      );
    },
  );
}

class _FakeRemote extends Fake implements ContentRemoteDataSource {
  /// Shu bob yuklanishi `isCancelled` true bo'lguncha "osilib" turadi.
  Set<int> block = {};
  final List<int> requested = [];
  final Map<int, Completer<void>> _started = {};

  Future<void> started(int order) =>
      (_started[order] ??= Completer<void>()).future;

  @override
  Future<ContentResponseModel> getFullContent(
    String bookId, {
    required String deviceId,
    required String format,
  }) async => ContentResponseModel(
    expiresAt: DateTime.now().add(const Duration(days: 30)),
    chapters: [
      for (final o in [1, 2, 3])
        ChapterModel(
          order: o,
          url: 'https://cdn.test/ch$o',
          wrappedKey: 'wk$o',
          iv: '00' * 16,
          mime: 'audio/mpeg',
        ),
    ],
  );

  @override
  Future<void> downloadToFile(
    String url,
    File target, {
    void Function(int received, int total)? onProgress,
    bool Function()? isCancelled,
  }) async {
    final order = int.parse(url.substring(url.lastIndexOf('ch') + 2));
    requested.add(order);
    final part = File('${target.path}.part')
      ..createSync(recursive: true)
      ..writeAsBytesSync([1, 2]);
    onProgress?.call(2, 4);
    final started = _started[order] ??= Completer<void>();
    if (!started.isCompleted) started.complete();
    while (block.contains(order)) {
      if (isCancelled?.call() ?? false) {
        throw const DownloadCancelledException();
      }
      await Future<void>.delayed(const Duration(milliseconds: 5));
    }
    part.renameSync(target.path);
  }
}

class _FakeCrypto extends Fake implements DeviceCryptoService {}

class _FakeAuth extends Fake implements AuthHiveService {
  @override
  String getDeviceId() => 'dev';
}

class _FakePathProvider extends Fake
    with MockPlatformInterfaceMixin
    implements PathProviderPlatform {
  _FakePathProvider(this.dir);
  final String dir;
  @override
  Future<String?> getApplicationSupportPath() async => dir;
}
