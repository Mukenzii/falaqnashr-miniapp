import 'dart:typed_data';

/// Browser crypto is only used by the web build.
Future<(String, String)> webGenerateKeyPairPems() =>
    throw UnsupportedError('web only');

Future<Uint8List> webUnwrapDek(String privatePem, String wrappedKeyBase64) =>
    throw UnsupportedError('web only');

Future<Uint8List> webAesCtr(Uint8List key, Uint8List iv, Uint8List data) =>
    throw UnsupportedError('web only');
