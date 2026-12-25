import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:falaq_nashr/core/services/device_crypto_service.dart';
import 'package:falaq_nashr/core/services/encrypted_stream_audio_source.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final rnd = Random(3);
  final key = Uint8List.fromList(List.generate(32, (_) => rnd.nextInt(256)));
  const iv = '0a0b0c0d0e0f00010203040500fffffe';
  final plain = Uint8List.fromList(
    List.generate(300000, (_) => rnd.nextInt(256)),
  );
  // CTR simmetrik — "decrypt" shifrlaydi ham.
  final encrypted = DeviceCryptoService.aesCtrDecrypt(
    data: plain,
    key: key,
    ivHex: iv,
  );

  late HttpServer server;
  late bool ignoreRange;
  int cutAfter = 0; // >0: birinchi so'rovda shuncha baytdan keyin uzadi
  var requests = 0;

  setUp(() async {
    ignoreRange = false;
    cutAfter = 0;
    requests = 0;
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    server.listen((req) async {
      if (req.uri.queryParameters['sig'] != 'fresh') {
        req.response.statusCode = HttpStatus.forbidden; // eskirgan signed URL
        await req.response.close();
        return;
      }
      requests++;
      final range = req.headers.value(HttpHeaders.rangeHeader);
      if (cutAfter > 0 && requests == 1) {
        // Yarmini yuborib ulanishni uzamiz (mobil tarmoq uzilishi).
        final m = RegExp(r'bytes=(\d+)-').firstMatch(range ?? 'bytes=0-');
        final from = int.parse(m![1]!);
        req.response.statusCode = HttpStatus.partialContent;
        req.response.headers.set(
          'content-range',
          'bytes $from-${encrypted.length - 1}/${encrypted.length}',
        );
        req.response.contentLength = encrypted.length - from;
        // detachSocket() sarlavhani yozib socketni beradi (tana yozilmasdan
        // oldin chaqirish shart — aks holda tana tugashini kutib qoladi).
        final socket = await req.response.detachSocket();
        socket.add(encrypted.sublist(from, from + cutAfter));
        await socket.flush();
        socket.destroy();
        return;
      }
      if (range == null || ignoreRange) {
        req.response.statusCode = HttpStatus.ok;
        req.response.contentLength = encrypted.length;
        req.response.add(encrypted);
      } else {
        final m = RegExp(r'bytes=(\d+)-(\d*)').firstMatch(range)!;
        final from = int.parse(m[1]!);
        final to = m[2]!.isEmpty ? encrypted.length - 1 : int.parse(m[2]!);
        req.response.statusCode = HttpStatus.partialContent;
        req.response.headers.set(
          'content-range',
          'bytes $from-$to/${encrypted.length}',
        );
        req.response.contentLength = to - from + 1;
        req.response.add(encrypted.sublist(from, to + 1));
      }
      await req.response.close();
    });
  });

  tearDown(() => server.close(force: true));

  String url(String sig) => 'http://127.0.0.1:${server.port}/a.enc?sig=$sig';

  Future<Uint8List> read(EncryptedStreamAudioSource s, [int? a, int? b]) async {
    final res = await s.request(a, b);
    expect(res.sourceLength, plain.length);
    expect(res.offset, a ?? 0);
    expect(res.contentLength, (b ?? plain.length) - (a ?? 0));
    final out = BytesBuilder();
    await for (final c in res.stream) {
      out.add(c);
    }
    return out.toBytes();
  }

  test('Range bilan istalgan offsetdan to\'g\'ri ochadi', () async {
    final s = EncryptedStreamAudioSource(url: url('fresh'), key: key, ivHex: iv);
    expect(await read(s), plain);
    expect(await read(s, 100003), plain.sublist(100003));
    expect(await read(s, 4096, 70001), plain.sublist(4096, 70001));
  });

  test('403 (eskirgan URL) → refreshUrl bilan davom etadi', () async {
    var refreshed = 0;
    final s = EncryptedStreamAudioSource(
      url: url('expired'),
      key: key,
      ivHex: iv,
      refreshUrl: () async {
        refreshed++;
        return url('fresh');
      },
    );
    expect(await read(s, 12345), plain.sublist(12345));
    expect(await read(s, 777), plain.sublist(777)); // yangi URL eslab qolingan
    expect(refreshed, 1);
  });

  test('Lokal shifrlangan fayl: istalgan offsetdan to\'g\'ri ochadi', () async {
    final dir = await Directory.systemTemp.createTemp('falaq_audio_test');
    addTearDown(() => dir.delete(recursive: true));
    final file = File('${dir.path}/ch1.enc')..writeAsBytesSync(encrypted);
    final s = EncryptedFileAudioSource(file: file, key: key, ivHex: iv);

    Future<Uint8List> readFile([int? a, int? b]) async {
      final res = await s.request(a, b);
      expect(res.sourceLength, plain.length);
      expect(res.offset, a ?? 0);
      expect(res.contentLength, (b ?? plain.length) - (a ?? 0));
      final out = BytesBuilder();
      await for (final c in res.stream) {
        out.add(c);
      }
      return out.toBytes();
    }

    expect(await readFile(), plain);
    expect(await readFile(123457), plain.sublist(123457));
    expect(
      await readFile(65536, 65536 + 4099),
      plain.sublist(65536, 65536 + 4099),
    );
    // Fayl diskda shifrlangan holda qoladi.
    expect(file.readAsBytesSync(), encrypted);
  });

  test('ulanish o\'rtada uzilsa - qayta ulanib oxirigacha to\'g\'ri ochadi', () async {
    cutAfter = 70000;
    final s = EncryptedStreamAudioSource(url: url('fresh'), key: key, ivHex: iv);
    expect(await read(s, 12345), plain.sublist(12345));
    expect(requests, 2); // uzilgan + davom ettirilgan
  });

  test('Server Range\'ni e\'tiborsiz qoldirsa (200) — boshini tashlab ochadi',
      () async {
    ignoreRange = true;
    final s = EncryptedStreamAudioSource(url: url('fresh'), key: key, ivHex: iv);
    expect(await read(s, 50001), plain.sublist(50001));
  });
}
