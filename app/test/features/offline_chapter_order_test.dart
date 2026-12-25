import 'dart:io';
import 'dart:typed_data';

import 'package:falaq_nashr/core/services/device_crypto_service.dart';
import 'package:falaq_nashr/core/storage/auth_hive_service.dart';
import 'package:falaq_nashr/features/content/data/datasources/content_remote_datasource.dart';
import 'package:falaq_nashr/features/content/data/models/offline_entry.dart';
import 'package:falaq_nashr/features/content/domain/content_service.dart';
import 'package:falaq_nashr/features/content/domain/offline_download_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive/hive.dart';
import 'package:path_provider_platform_interface/path_provider_platform_interface.dart';
import 'package:plugin_platform_interface/plugin_platform_interface.dart';

class _FakeCrypto extends Fake implements DeviceCryptoService {
  @override
  Future<Uint8List> unwrapKey(String wrappedKeyBase64) async => Uint8List(32);
}

class _FakePathProvider extends Fake
    with MockPlatformInterfaceMixin
    implements PathProviderPlatform {
  _FakePathProvider(this.dir);
  final String dir;
  @override
  Future<String?> getApplicationSupportPath() async => dir;
}

OfflineChapter _ch(int order) => OfflineChapter(
  order: order,
  fileName: 'b1_AUDIO_ch_$order.enc',
  wrappedKey: 'wk$order',
  iv: '00' * 16,
  mime: 'audio/mpeg',
  sizeBytes: 3,
);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late Directory tmp;
  late OfflineDownloadService service;

  setUp(() async {
    tmp = await Directory.systemTemp.createTemp('falaq_offline_test');
    PathProviderPlatform.instance = _FakePathProvider(tmp.path);
    Hive.init('${tmp.path}/hive');
    service = OfflineDownloadService(
      remoteDataSource: _FakeRemote(),
      cryptoService: _FakeCrypto(),
      authHiveService: _FakeAuth(),
    );
    await service.init();

    // Foydalanuvchi 3-, keyin 1-, keyin 2-bobni yuklab olgan — ro'yxat
    // tartibi kontent tartibiga mos EMAS (aynan shu holat xato berardi).
    final content = Directory('${tmp.path}/offline_content')
      ..createSync(recursive: true);
    for (final o in [3, 1, 2]) {
      File('${content.path}/b1_AUDIO_ch_$o.enc').writeAsBytesSync([o, o, o]);
    }
    final entry = OfflineEntry(
      bookId: 'b1',
      format: ContentFormat.audio,
      fileName: 'b1_AUDIO_ch_3.enc',
      wrappedKey: 'wk3',
      iv: '00' * 16,
      mime: 'audio/mpeg',
      title: 'Kitob',
      downloadedAt: DateTime.now(),
      chapters: [_ch(3), _ch(1), _ch(2)],
    );
    await Hive.box(OfflineDownloadService.boxName).put(
      OfflineEntry.makeKey('b1', ContentFormat.audio),
      entry.toMap(),
    );
  });

  tearDown(() async {
    await Hive.close();
    await tmp.delete(recursive: true);
  });

  test('isChapterDownloaded — order bo\'yicha (1..17), indeks emas', () {
    expect(service.isChapterDownloaded('b1', ContentFormat.audio, 1), isTrue);
    expect(service.isChapterDownloaded('b1', ContentFormat.audio, 2), isTrue);
    expect(service.isChapterDownloaded('b1', ContentFormat.audio, 3), isTrue);
    // 0 — kontent INDEKSI (1-bob) edi; order sifatida u hech qachon topilmaydi.
    expect(service.isChapterDownloaded('b1', ContentFormat.audio, 0), isFalse);
    expect(service.isChapterDownloaded('b1', ContentFormat.audio, 4), isFalse);
  });

  test('openAudioFile — order 2 aynan 2-bob faylini beradi (ro\'yxat tartibidan qat\'i nazar)', () async {
    for (final order in [1, 2, 3]) {
      final res = await service.openAudioFile('b1', chapterOrder: order);
      final file = res.fold((f) => throw StateError(f.message), (a) => a.file);
      expect(file.path, endsWith('b1_AUDIO_ch_$order.enc'), reason: 'order $order');
      expect(file.readAsBytesSync(), [order, order, order]);
    }
  });

  test('yuklab olinmagan bob (order 4) → aniq xato, boshqa bob emas', () async {
    final res = await service.openAudioFile('b1', chapterOrder: 4);
    expect(res.isLeft(), isTrue);
    expect(res.fold((f) => f.message, (_) => ''), contains('4'));
  });
}

class _FakeRemote extends Fake implements ContentRemoteDataSource {}

class _FakeAuth extends Fake implements AuthHiveService {
  @override
  String getDeviceId() => 'dev';
}
