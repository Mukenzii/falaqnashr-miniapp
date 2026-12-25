import 'dart:async';
import 'dart:isolate';
import 'dart:typed_data';

import 'device_crypto_service.dart';

/// AES-256-CTR deshifrlashni ALOHIDA, uzoq yashaydigan isolate'da bajaradi.
///
/// Nega: audio stream'ining har bir bo'lagi (64 KB) `cipher.process` bilan
/// ochiladi. Player bob boshida 10 daqiqalik buferni (~19 MB) darhol o'qiydi —
/// bu pure-Dart AES'da telefonda sekundlab CPU ishi. Asosiy isolate'da
/// bajarilsa UI qotadi, `setState`/platform-channel xabarlari kechikadi va
/// bob "kutib qoladi". Bu yerda ish alohida isolate'ga ko'chadi; baytlar
/// [TransferableTypedData] bilan nusxalanmasdan uzatiladi.
///
/// Har oqim o'z `id`si bilan boshlanadi (kalit, IV, offset); bo'laklar tartib
/// bilan yuboriladi va shu tartibda qaytadi (isolate bitta, ketma-ket ishlaydi).
class AesCtrWorker {
  AesCtrWorker._();
  static final AesCtrWorker instance = AesCtrWorker._();

  SendPort? _toWorker;
  Future<SendPort>? _starting;
  int _nextId = 0;
  final Map<int, StreamController<Uint8List>> _sessions = {};

  Future<SendPort> _ensureStarted() {
    final existing = _toWorker;
    if (existing != null) return Future.value(existing);
    return _starting ??= () async {
      final fromWorker = ReceivePort();
      await Isolate.spawn(
        _workerMain,
        fromWorker.sendPort,
        debugName: 'aes-ctr-worker',
      );
      final ready = Completer<SendPort>();
      fromWorker.listen((message) {
        if (message is SendPort) {
          ready.complete(message);
          return;
        }
        final (int id, Object payload) = message as (int, Object);
        final session = _sessions[id];
        if (session == null) return; // bekor qilingan oqim
        if (payload is TransferableTypedData) {
          session.add(payload.materialize().asUint8List());
        } else {
          session.addError(payload);
        }
      });
      final port = await ready.future;
      _toWorker = port;
      return port;
    }();
  }

  /// [encrypted] oqimini [from] offsetdan boshlab ochib beradi. [skip] —
  /// boshidan tashlab yuboriladigan baytlar (server Range'ni e'tiborsiz qoldirib
  /// faylni boshidan berganda).
  Stream<List<int>> decrypt(
    Stream<List<int>> encrypted, {
    required Uint8List key,
    required String ivHex,
    required int from,
    int skip = 0,
  }) async* {
    final port = await _ensureStarted();
    final id = _nextId++;
    // Har bo'lak uchun javobni kutamiz — bir vaqtda bitta bo'lak yo'lda bo'ladi,
    // xotira o'smaydi, tartib buzilmaydi.
    final replies = StreamController<Uint8List>();
    _sessions[id] = replies;
    final queue = StreamIterator(replies.stream);
    port.send((id, _Start(key, ivHex, from)));
    var toSkip = skip;
    try {
      await for (final chunk in encrypted) {
        var data = chunk is Uint8List ? chunk : Uint8List.fromList(chunk);
        if (toSkip > 0) {
          if (data.length <= toSkip) {
            toSkip -= data.length;
            continue;
          }
          data = Uint8List.sublistView(data, toSkip);
          toSkip = 0;
        }
        // sublistView bo'lsa nusxa (Transferable butun buferni oladi).
        final own =
            data.offsetInBytes == 0 &&
                data.lengthInBytes == data.buffer.lengthInBytes
            ? data
            : Uint8List.fromList(data);
        port.send((id, TransferableTypedData.fromList([own])));
        if (!await queue.moveNext()) break;
        yield queue.current;
      }
    } finally {
      // Player oqimni uzsa (surish/to'xtatish) ham shu yerga kelamiz.
      port.send((id, const _End()));
      _sessions.remove(id);
      // Avval obunani bekor qilamiz: `close()`ni pauzadagi StreamIterator bilan
      // kutib bo'lmaydi (done yetib bormaydi → abadiy osilib qoladi).
      await queue.cancel();
      unawaited(replies.close());
    }
  }
}

class _Start {
  const _Start(this.key, this.ivHex, this.offset);
  final Uint8List key;
  final String ivHex;
  final int offset;
}

class _End {
  const _End();
}

void _workerMain(SendPort toMain) {
  final inbox = ReceivePort();
  toMain.send(inbox.sendPort);
  final ciphers = <int, dynamic>{};
  inbox.listen((message) {
    final (int id, Object payload) = message as (int, Object);
    try {
      if (payload is _Start) {
        ciphers[id] = DeviceCryptoService.aesCtrCipherAt(
          key: payload.key,
          ivHex: payload.ivHex,
          offset: payload.offset,
        );
      } else if (payload is _End) {
        ciphers.remove(id);
      } else if (payload is TransferableTypedData) {
        final cipher = ciphers[id];
        if (cipher == null) return;
        final out = cipher.process(payload.materialize().asUint8List());
        toMain.send((id, TransferableTypedData.fromList([out as Uint8List])));
      }
    } catch (e) {
      toMain.send((id, e));
    }
  });
}
