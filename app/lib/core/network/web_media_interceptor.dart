import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

/// Web (Telegram Mini App) only. Browsers refuse cross-origin downloads from
/// the storage hosts, so every storage link in an API response is rewritten to
/// a same-origin path that the web server forwards:
///
/// * public files  `https://<x>.r2.dev/<path>`                    -> `/media/<host>/<path>`
/// * signed files  `https://<x>.r2.cloudflarestorage.com/<path>`  -> `/r2/<host>/<path>`
///
/// The mobile builds never add this interceptor.
class WebMediaInterceptor extends Interceptor {
  static final RegExp _storage = RegExp(
    r'^https://([a-z0-9.-]+\.(?:r2\.dev|r2\.cloudflarestorage\.com))(/.*)$',
  );

  static String rewrite(String url) {
    final m = _storage.firstMatch(url);
    if (m == null) return url;
    final host = m.group(1)!;
    final prefix = host.endsWith('.r2.dev') ? 'media' : 'r2';
    return '${Uri.base.origin}/$prefix/$host${m.group(2)}';
  }

  static dynamic _walk(dynamic value) {
    if (value is String) {
      return value.startsWith('https://') ? rewrite(value) : value;
    }
    if (value is List) {
      for (var i = 0; i < value.length; i++) {
        value[i] = _walk(value[i]);
      }
      return value;
    }
    if (value is Map) {
      for (final key in value.keys.toList()) {
        value[key] = _walk(value[key]);
      }
      return value;
    }
    return value;
  }

  @override
  void onResponse(Response response, ResponseInterceptorHandler handler) {
    if (kIsWeb) {
      try {
        response.data = _walk(response.data);
      } catch (_) {
        // Unmodifiable (cached) payloads are left as they are.
      }
    }
    handler.next(response);
  }
}
