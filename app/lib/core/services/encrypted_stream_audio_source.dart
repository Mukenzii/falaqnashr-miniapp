// ignore_for_file: experimental_member_use
import 'package:http/http.dart' as http;
import 'device_crypto_web_stub.dart'
    if (dart.library.js_interop) 'device_crypto_web.dart';
import 'web_audio_blob_stub.dart'
    if (dart.library.js_interop) 'web_audio_blob_web.dart';
import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:just_audio/just_audio.dart';

import 'aes_ctr_worker.dart';

/// Shifrlangan audioni (R2 signed URL) to'liq yuklab olmasdan, PROGRESSIV
/// o'ynatish uchun manba (CONTENT_PIPELINE: "CTR rejimi tufayli ilova HTTP Range
/// bilan kerakli baytdan boshlab ochib, audioni sura oladi").
///
/// Player so'ragan har bir bayt oralig'i uchun R2'ga `Range` so'rovi yuboriladi,
/// kelgan bo'laklar AES-256-CTR'da (hisoblagich shu offsetga surilgan holda)
/// uchib-uchib ochiladi. Fayl diskka ham, xotiraga ham to'liq tushmaydi (DRM §8).
class EncryptedStreamAudioSource extends StreamAudioSource {
  EncryptedStreamAudioSource({
    required String url,
    required Uint8List key,
    required String ivHex,
    String? contentType,
    this.refreshUrl,
  }) : _url = url,
       _key = key,
       _ivHex = ivHex,
       _contentType = (contentType != null && contentType.startsWith('audio'))
           ? contentType
           : 'audio/mpeg' {
    AudioProxyStats.sourceCreated();
  }

  String _url;
  final Uint8List _key;
  final String _ivHex;
  final String _contentType;

  /// Web (Telegram Mini App) build: the browser player cannot read a Dart
  /// stream, so the chapter is downloaded, decrypted in memory and handed over
  /// as a blob URL.
  Future<AudioSource> toWebSource() async {
    var res = await http.get(Uri.parse(_url));
    if (res.statusCode == 403 && refreshUrl != null) {
      final fresh = await refreshUrl!();
      if (fresh != null && fresh.isNotEmpty) {
        _url = fresh;
        res = await http.get(Uri.parse(_url));
      }
    }
    if (res.statusCode != 200) {
      throw StateError('Audio download failed (${res.statusCode})');
    }
    final iv = Uint8List.fromList([
      for (var i = 0; i < _ivHex.length; i += 2)
        int.parse(_ivHex.substring(i, i + 2), radix: 16),
    ]);
    final plain = await webAesCtr(_key, iv, res.bodyBytes);
    return AudioSource.uri(Uri.parse(audioBlobUrl(plain, _contentType)));
  }

  /// Signed URL eskirganda (R2 → 403) yangisini olib beradi. Uzoq tinglash
  /// sessiyasida (pauza, keyin surish) URL TTL'i tugashi mumkin.
  final Future<String?> Function()? refreshUrl;

  static final HttpClient _client = HttpClient()
    ..connectionTimeout = const Duration(seconds: 30)
    ..autoUncompress = false;

  /// R2'ga ulanishlarni OLDINDAN ochib qo'yadi (DNS + TLS handshake ~0.5–1s).
  ///
  /// Player bobni ochishda ikkita ulanish ishlatadi: fayl boshi (sarlavha) va
  /// saqlangan joy. Birinchisi yarmida uzilgani uchun qayta ishlatilmaydi —
  /// shuning uchun [connections] ta bo'sh ulanish tayyorlab qo'yamiz. URL ma'lum
  /// bo'lishi bilan chaqiriladi (kalit ochilishi/progress so'rovi bilan parallel).
  /// Xatolar e'tiborsiz — bu faqat tezlashtirish.
  static Future<void> prewarm(String url, {int connections = 2}) async {
    if (url.isEmpty) return;
    final uri = Uri.tryParse(url);
    if (uri == null || !uri.hasScheme) return;
    await Future.wait([
      for (var i = 0; i < connections; i++)
        () async {
          try {
            final request = await _client.getUrl(uri);
            request.headers.set(HttpHeaders.rangeHeader, 'bytes=0-0');
            final response = await request.close();
            // To'liq o'qilgan javob — ulanish pool'ga qaytadi (keep-alive).
            await response.drain<void>();
          } catch (e) {
            // Faqat tezlashtirish — lekin R2'ga umuman yetib bo'lmayotgani
            // (DNS/VPN/blok) shu yerda birinchi bo'lib bilinadi; diagnostika uchun.
            AudioProxyStats.prewarmError = e;
            AudioProxyStats.prewarmErrorAt = DateTime.now();
            debugPrint('[audio stream] prewarm xatosi: $e');
          }
        }(),
    ]);
  }

  /// Manba so'rovida ([request]) oxirgi yuz bergan xato va vaqti.
  ///
  /// just_audio proksisi `request()` xatosini YUTADI: uni faqat konsolga chiqarib,
  /// player'ga HTTP 500 qaytaradi. Player (iOS'da AVPlayer) esa o'zining
  /// "-11800 / operation could not be completed" kabi kodini beradi — undan
  /// tarmoq uzilganini ham, R2 403 berganini ham bilib bo'lmaydi va foydalanuvchi
  /// umumiy "Audioni o'ynatishda xatolik" ko'radi. Shuning uchun asl sababni shu
  /// yerda saqlaymiz; [audioErrorMessage] player xatosi kelganda shuni qaraydi.
  static Object? lastRequestError;
  static DateTime? lastRequestErrorAt;

  @override
  Future<StreamAudioResponse> request([int? start, int? end]) async {
    AudioProxyStats.proxyRequests++;
    try {
      return await _request(start, end);
    } catch (e) {
      lastRequestError = e;
      lastRequestErrorAt = DateTime.now();
      debugPrint('[audio stream] manba xatosi: $e');
      rethrow;
    }
  }

  Future<StreamAudioResponse> _request(int? start, int? end) async {
    final from = start ?? 0;
    final watch = Stopwatch()..start();

    var response = await _open(from, end);
    if ((response.statusCode == HttpStatus.forbidden ||
            response.statusCode == HttpStatus.unauthorized) &&
        refreshUrl != null) {
      await response.drain<void>();
      final fresh = await refreshUrl!();
      if (fresh != null && fresh.isNotEmpty) {
        _url = fresh;
        response = await _open(from, end);
      }
    }

    final status = response.statusCode;
    if (status != HttpStatus.partialContent && status != HttpStatus.ok) {
      await response.drain<void>();
      throw HttpException('Audio stream: HTTP $status');
    }

    // 206 → server oraliqni berdi. 200 → Range e'tiborsiz qoldirilgan, fayl
    // boshidan kelyapti: `from` baytgacha tashlab yuboramiz.
    final ranged = status == HttpStatus.partialContent;
    final length = response.contentLength; // noma'lum bo'lsa -1
    final sourceLength = ranged
        ? (_totalFromContentRange(response.headers.value('content-range')) ??
              (length >= 0 && end == null ? from + length : null))
        : (length >= 0 ? length : null);
    final until = end ?? sourceLength;

    debugPrint(
      '[audio stream] HTTP $status bytes=$from-${end ?? ''}/$sourceLength '
      '(${watch.elapsedMilliseconds}ms)',
    );

    return StreamAudioResponse(
      sourceLength: sourceLength,
      contentLength: until == null ? null : until - from,
      offset: from,
      stream: _decryptFrom(
        _resumableBody(response, from: from, end: end, skip: ranged ? 0 : from),
        key: _key,
        ivHex: _ivHex,
        from: from,
      ),
      contentType: _contentType,
    );
  }

  /// Javob tanasini beradi; ulanish o'rtada uzilsa (mobil tarmoq, R2 "Connection
  /// closed while receiving data") yetkazilgan baytdan keyingisidan QAYTA ulanib
  /// davom ettiradi — player buni sezmaydi. Ilgari oqim shu yerda tugab,
  /// ExoPlayer "Content size below specified contentLength" bilan to'xtardi.
  ///
  /// [skip] — birinchi javob 200 (Range'siz) bo'lsa boshidan tashlab
  /// yuboriladigan baytlar. Qayta ulanishda ham 200 kelsa xuddi shunday.
  Stream<List<int>> _resumableBody(
    HttpClientResponse first, {
    required int from,
    required int? end,
    required int skip,
  }) async* {
    var response = first;
    var toSkip = skip;
    var delivered = 0; // player'ga (deshifrlashga) uzatilgan baytlar
    var attempts = 0;
    while (true) {
      try {
        await for (final chunk in response) {
          var data = chunk;
          if (toSkip > 0) {
            if (data.length <= toSkip) {
              toSkip -= data.length;
              continue;
            }
            data = data.sublist(toSkip);
            toSkip = 0;
          }
          delivered += data.length;
          yield data;
        }
        return; // normal tugadi
      } on IOException catch (e) {
        final next = from + delivered;
        final done = end != null && next >= end;
        if (done || attempts >= _maxReconnects) rethrow;
        attempts++;
        debugPrint(
          '[audio stream] uzildi ($e) — $next dan qayta ulanish #$attempts',
        );
        await Future<void>.delayed(Duration(milliseconds: 400 * attempts));
        response = await _open(next, end);
        if (response.statusCode == HttpStatus.forbidden && refreshUrl != null) {
          await response.drain<void>();
          final fresh = await refreshUrl!();
          if (fresh != null && fresh.isNotEmpty) _url = fresh;
          response = await _open(next, end);
        }
        if (response.statusCode == HttpStatus.partialContent) {
          toSkip = 0;
        } else if (response.statusCode == HttpStatus.ok) {
          toSkip = next; // server boshidan berdi — yetkazilganini tashlaymiz
        } else {
          await response.drain<void>();
          throw HttpException('Audio stream: HTTP ${response.statusCode}');
        }
      }
    }
  }

  static const int _maxReconnects = 6;

  Future<HttpClientResponse> _open(int from, int? end) async {
    final request = await _client.getUrl(Uri.parse(_url));
    // HTTP Range oxiri inklyuziv, just_audio'niki eksklyuziv.
    request.headers.set(
      HttpHeaders.rangeHeader,
      'bytes=$from-${end == null ? '' : end - 1}',
    );
    return request.close();
  }

  /// `bytes 100-199/5000` → 5000.
  static int? _totalFromContentRange(String? header) {
    if (header == null) return null;
    final slash = header.lastIndexOf('/');
    if (slash < 0) return null;
    return int.tryParse(header.substring(slash + 1).trim());
  }
}

/// Yuklab olingan (diskda SHIFRLANGAN holda turgan) audio bobini to'liq ochmasdan
/// o'ynatish uchun manba. Player so'ragan bayt oralig'i fayldan o'qilib, AES-CTR'da
/// o'sha offsetdan ochiladi — fayl diskda ochiq holga kelmaydi (DRM §8).
///
/// Ilgari butun fayl xotiraga o'qilib, to'liq deshifrlanardi: 100 MB'li bobda bu
/// bir necha soniya olib, bob almashish "osilib" qolardi.
class EncryptedFileAudioSource extends StreamAudioSource {
  EncryptedFileAudioSource({
    required File file,
    required Uint8List key,
    required String ivHex,
    String? contentType,
  }) : _file = file,
       _key = key,
       _ivHex = ivHex,
       _contentType = (contentType != null && contentType.startsWith('audio'))
           ? contentType
           : 'audio/mpeg' {
    AudioProxyStats.sourceCreated();
  }

  final File _file;
  final Uint8List _key;
  final String _ivHex;
  final String _contentType;

  @override
  Future<StreamAudioResponse> request([int? start, int? end]) async {
    AudioProxyStats.proxyRequests++;
    final length = await _file.length();
    final from = (start ?? 0).clamp(0, length);
    final until = (end ?? length).clamp(from, length);
    debugPrint('[audio file] bytes=$from-${end ?? ''}/$length');
    return StreamAudioResponse(
      sourceLength: length,
      contentLength: until - from,
      offset: from,
      stream: _decryptFrom(
        _file.openRead(from, until),
        key: _key,
        ivHex: _ivHex,
        from: from,
      ),
      contentType: _contentType,
    );
  }
}

/// Shifrlangan bayt oqimini [from] offsetdan boshlab AES-256-CTR'da ochadi —
/// alohida isolate'da ([AesCtrWorker]), asosiy isolate va UI band bo'lmaydi.
/// [skip] — oqim boshidan tashlab yuboriladigan baytlar (server Range'ni
/// e'tiborsiz qoldirib, faylni boshidan berganda).
///
/// Player ulanishni uzsa (surish/to'xtatish) — `await for` obunasi bekor bo'lib,
/// manba (R2 ulanishi / fayl) ham yopiladi.
Stream<List<int>> _decryptFrom(
  Stream<List<int>> encrypted, {
  required Uint8List key,
  required String ivHex,
  required int from,
  int skip = 0,
}) => AesCtrWorker.instance.decrypt(
  encrypted,
  key: key,
  ivHex: ivHex,
  from: from,
  skip: skip,
);

/// Player ↔ lokal proksi ↔ manba zanjiri diagnostikasi.
///
/// iOS'da audio `http://127.0.0.1` proksi orqali AVPlayer'ga beriladi. Player
/// xato berganda uch holatni ajratish kerak: (1) proksiga so'rov UMUMAN kelmadi —
/// player lokal ulanishni ocholmadi (ATS, Screen Time kontent filtri, ba'zi
/// VPN'lar); (2) so'rov keldi, lekin manba (R2) javob bermadi — tarmoq/DNS/403;
/// (3) manba ishladi, player o'zi dekodlay olmadi. Har biri boshqa xabar.
class AudioProxyStats {
  AudioProxyStats._();

  /// Jami proksi so'rovlari (stream + fayl manbalari).
  static int proxyRequests = 0;
  static int _requestsAtLastSource = 0;

  static void sourceCreated() {
    _requestsAtLastSource = proxyRequests;
    prewarmError = null;
    prewarmErrorAt = null;
  }

  /// Oxirgi manba yaratilgandan beri player proksiga kamida bitta so'rov yubordimi.
  static bool get proxyReachedSinceLastSource =>
      proxyRequests > _requestsAtLastSource;

  /// R2'ga oldindan ulanish xatosi (bo'lsa) — tarmoqqa umuman chiqib bo'lmayotganini
  /// player so'rovidan oldinroq ko'rsatadi.
  static Object? prewarmError;
  static DateTime? prewarmErrorAt;
}
