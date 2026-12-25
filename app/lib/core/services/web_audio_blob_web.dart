import 'dart:js_interop';
import 'dart:typed_data';

import 'package:web/web.dart' as web;

/// Wraps decrypted audio in an in-memory blob the browser's player can open.
String audioBlobUrl(Uint8List bytes, String contentType) {
  final blob = web.Blob(
    [bytes.toJS].toJS,
    web.BlobPropertyBag(type: contentType),
  );
  return web.URL.createObjectURL(blob);
}
