import 'dart:convert';
import 'dart:js_interop';
import 'dart:js_interop_unsafe';
import 'dart:typed_data';

import 'package:web/web.dart' as web;

// Web build: the same device cryptography as on the phone (RSA-2048,
// RSA-OAEP/SHA-256, AES-256-CTR), done by the browser's built-in crypto. The
// pure-Dart maths runs on the page's only thread and freezes the app there.

web.SubtleCrypto get _subtle => web.window.crypto.subtle;

JSObject _rsaOaep({bool forGenerate = false}) {
  final alg = JSObject()
    ..setProperty('name'.toJS, 'RSA-OAEP'.toJS)
    ..setProperty('hash'.toJS, 'SHA-256'.toJS);
  if (forGenerate) {
    alg
      ..setProperty('modulusLength'.toJS, 2048.toJS)
      ..setProperty('publicExponent'.toJS, Uint8List.fromList([1, 0, 1]).toJS);
  }
  return alg;
}

String _pem(String label, Uint8List der) {
  final b64 = base64Encode(der);
  final lines = <String>[
    for (var i = 0; i < b64.length; i += 64)
      b64.substring(i, i + 64 > b64.length ? b64.length : i + 64),
  ];
  return '-----BEGIN $label-----\n${lines.join('\n')}\n-----END $label-----';
}

Uint8List _der(String pem) => base64Decode(
  pem.replaceAll(RegExp(r'-----[A-Z ]+-----'), '').replaceAll(RegExp(r'\s'), ''),
);

Uint8List _bytes(JSAny? buffer) => (buffer as JSArrayBuffer).toDart.asUint8List();

/// Returns (private PKCS#8 PEM, public SPKI PEM).
Future<(String, String)> webGenerateKeyPairPems() async {
  final pair =
      (await _subtle
              .generateKey(
                _rsaOaep(forGenerate: true),
                true,
                ['encrypt'.toJS, 'decrypt'.toJS].toJS,
              )
              .toDart)
          as JSObject;
  final private = _bytes(await _subtle.exportKey('pkcs8', pair.getProperty<web.CryptoKey>('privateKey'.toJS)).toDart);
  final public = _bytes(await _subtle.exportKey('spki', pair.getProperty<web.CryptoKey>('publicKey'.toJS)).toDart);
  return (_pem('PRIVATE KEY', private), _pem('PUBLIC KEY', public));
}

Future<Uint8List> webUnwrapDek(String privatePem, String wrappedKeyBase64) async {
  final key = await _subtle
      .importKey(
        'pkcs8',
        _der(privatePem).toJS,
        _rsaOaep(),
        false,
        ['decrypt'.toJS].toJS,
      )
      .toDart;
  final plain = await _subtle
      .decrypt(_rsaOaep(), key, base64Decode(wrappedKeyBase64).toJS)
      .toDart;
  return _bytes(plain);
}

/// AES-256-CTR with a full 128-bit counter (same as the phone build).
Future<Uint8List> webAesCtr(Uint8List key, Uint8List iv, Uint8List data) async {
  final alg = JSObject()
    ..setProperty('name'.toJS, 'AES-CTR'.toJS)
    ..setProperty('counter'.toJS, iv.toJS)
    ..setProperty('length'.toJS, 128.toJS);
  final name = JSObject()..setProperty('name'.toJS, 'AES-CTR'.toJS);
  final cryptoKey = await _subtle
      .importKey('raw', key.toJS, name, false, ['decrypt'.toJS].toJS)
      .toDart;
  return _bytes(await _subtle.decrypt(alg, cryptoKey, data.toJS).toDart);
}
