import 'dart:typed_data';

/// Only the web build turns decrypted audio into a blob URL.
String audioBlobUrl(Uint8List bytes, String contentType) =>
    throw UnsupportedError('web only');
