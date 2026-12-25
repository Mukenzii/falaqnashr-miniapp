import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:falaq_nashr/core/network/dio_client.dart';
import 'package:falaq_nashr/features/content/data/datasources/content_remote_datasource.dart';
import 'package:flutter_test/flutter_test.dart';

class _FakeDio extends Fake implements DioClient {}

void main() {
  final rnd = Random(9);
  final data = Uint8List.fromList(List.generate(500000, (_) => rnd.nextInt(256)));

  late HttpServer server;
  late Directory tmp;
  var requests = 0;
  var cutAfter = 0; // >0: birinchi so'rovda shuncha baytdan keyin uzadi
  var stallAfter = 0; // >0: shuncha bayt yuborib, ulanishni ochiq "qotiradi"
  final ranges = <String?>[];

  setUp(() async {
    requests = 0;
    cutAfter = 0;
    stallAfter = 0;
    ranges.clear();
    tmp = await Directory.systemTemp.createTemp('falaq_dl_test');
    server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    server.listen((req) async {
      requests++;
      final range = req.headers.value(HttpHeaders.rangeHeader);
      ranges.add(range);
      var from = 0;
      if (range != null) {
        from = int.parse(RegExp(r'bytes=(\d+)-').firstMatch(range)![1]!);
        req.response.statusCode = HttpStatus.partialContent;
        req.response.headers.set(
          'content-range',
          'bytes $from-${data.length - 1}/${data.length}',
        );
      }
      req.response.contentLength = data.length - from;
      if (stallAfter > 0) {
        final socket = await req.response.detachSocket();
        socket.add(data.sublist(from, from + stallAfter));
        await socket.flush();
        return; // ulanish ochiq qoladi, boshqa bayt kelmaydi
      }
      if (cutAfter > 0 && requests == 1) {
        // Sarlavhadan keyin socketni olib, qisman tana yozib uzamiz.
        final socket = await req.response.detachSocket();
        socket.add(data.sublist(from, from + cutAfter));
        await socket.flush();
        socket.destroy();
        return;
      }
      req.response.add(data.sublist(from));
      await req.response.close();
    });
  });

  tearDown(() async {
    await server.close(force: true);
    await tmp.delete(recursive: true);
  });

  test('uzilgan yuklash .part dan Range bilan davom etadi', () async {
    cutAfter = 200000;
    final ds = ContentRemoteDataSourceImpl(_FakeDio());
    final target = File('${tmp.path}/ch_1.enc');
    var last = 0;
    await ds.downloadToFile(
      'http://127.0.0.1:${server.port}/f',
      target,
      onProgress: (r, t) {
        expect(t, data.length);
        expect(r, greaterThanOrEqualTo(last));
        last = r;
      },
    );
    expect(target.readAsBytesSync(), data);
    expect(File('${target.path}.part').existsSync(), isFalse);
    expect(requests, 2);
    expect(ranges[1], 'bytes=200000-'); // qolganidan davom etdi
    expect(last, data.length);
  });

  test('isCancelled → to\'xtaydi, .part qoladi va keyin davom etadi', () async {
    final ds = ContentRemoteDataSourceImpl(_FakeDio());
    final target = File('${tmp.path}/ch_3.enc');
    var stop = false;
    await expectLater(
      ds.downloadToFile(
        'http://127.0.0.1:${server.port}/f',
        target,
        isCancelled: () => stop,
        onProgress: (r, _) {
          if (r >= 100000) stop = true; // yuklash o'rtasida pauza
        },
      ),
      throwsA(isA<DownloadCancelledException>()),
    );
    final part = File('${target.path}.part');
    expect(target.existsSync(), isFalse);
    expect(part.lengthSync(), inInclusiveRange(100000, data.length - 1));

    final have = part.lengthSync();
    await ds.downloadToFile('http://127.0.0.1:${server.port}/f', target);
    expect(target.readAsBytesSync(), data);
    expect(ranges.last, 'bytes=$have-');
  });

  test('qotgan ulanishda ham pauza darhol ishlaydi', () async {
    stallAfter = 50000;
    final ds = ContentRemoteDataSourceImpl(_FakeDio());
    final target = File('${tmp.path}/ch_4.enc');
    var stop = false;
    final watch = Stopwatch()..start();
    Future<void>.delayed(const Duration(milliseconds: 800), () => stop = true);
    await expectLater(
      ds.downloadToFile(
        'http://127.0.0.1:${server.port}/f',
        target,
        isCancelled: () => stop,
      ),
      throwsA(isA<DownloadCancelledException>()),
    );
    expect(watch.elapsed, lessThan(const Duration(seconds: 3)));
    expect(File('${target.path}.part').lengthSync(), 50000);
  });

  test('ilova qayta ochilgandek: mavjud .part dan davom etadi', () async {
    final ds = ContentRemoteDataSourceImpl(_FakeDio());
    final target = File('${tmp.path}/ch_2.enc');
    File('${target.path}.part').writeAsBytesSync(data.sublist(0, 123456));
    // Ilova yozgan `.part` doim qaysi faylga tegishli ekani bilan keladi.
    File('${target.path}.part.meta').writeAsStringSync('\n${data.length}');
    await ds.downloadToFile('http://127.0.0.1:${server.port}/f', target);
    expect(target.readAsBytesSync(), data);
    expect(requests, 1);
    expect(ranges.single, 'bytes=123456-');
  });

  test('meta-siz eski .part ishlatilmaydi — noldan yuklanadi', () async {
    final ds = ContentRemoteDataSourceImpl(_FakeDio());
    final target = File('${tmp.path}/ch_2.enc');
    // Boshqa (eski) faylning qoldig'i — ETag/hajm yozuvi yo'q.
    File('${target.path}.part').writeAsBytesSync(List.filled(1234, 7));
    await ds.downloadToFile('http://127.0.0.1:${server.port}/f', target);
    expect(ranges.first, isNull);
    expect(target.readAsBytesSync(), data);
    expect(File('${target.path}.part.meta').existsSync(), isFalse);
  });

  test('server fayli o\'zgargan (hajm boshqa) — .part tashlanadi', () async {
    final ds = ContentRemoteDataSourceImpl(_FakeDio());
    final target = File('${tmp.path}/ch_3.enc');
    File('${target.path}.part').writeAsBytesSync(List.filled(1234, 7));
    // Eski fayl 999 bayt edi — server endi boshqa hajm beradi.
    File('${target.path}.part.meta').writeAsStringSync('\n999');
    await ds.downloadToFile('http://127.0.0.1:${server.port}/f', target);
    expect(ranges.first, 'bytes=1234-');
    expect(ranges.last, isNull);
    expect(target.readAsBytesSync(), data);
  });
}
