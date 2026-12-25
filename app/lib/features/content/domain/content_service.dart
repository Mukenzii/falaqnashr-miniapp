import 'dart:async';
import 'dart:convert';

import 'package:dartz/dartz.dart';
import 'package:flutter/foundation.dart';

import 'package:easy_localization/easy_localization.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/localization/locale_keys.g.dart';
import '../../../core/errors/failures.dart';
import '../../../core/services/device_crypto_service.dart';
import '../../../core/storage/auth_hive_service.dart';
import '../data/datasources/content_remote_datasource.dart';
import '../data/models/content_keys_model.dart';
import '../data/models/license_model.dart';
import 'decrypted_content_cache.dart';
import 'perf_trace.dart';

/// Content format constants (doc §8).
class ContentFormat {
  ContentFormat._();
  static const String audio = 'AUDIO';
  static const String ebook = 'EBOOK';
}

/// Deshifrlangan kontent: xom baytlar + MIME turi.
/// MIME server `mime` maydonidan keladi; bo'lmasa bayt imzosidan aniqlanadi.
class DecryptedContent {
  final Uint8List bytes;
  final String mime;
  final List<TocEntryModel> toc; // e-kitob mundarijasi (bo'lmasa bo'sh)

  const DecryptedContent({
    required this.bytes,
    required this.mime,
    this.toc = const [],
  });

  factory DecryptedContent.fromBytes(
    Uint8List bytes,
    String? serverMime, {
    List<TocEntryModel> toc = const [],
  }) {
    final mime = (serverMime != null && serverMime.isNotEmpty)
        ? serverMime
        : _sniff(bytes);
    return DecryptedContent(bytes: bytes, mime: mime, toc: toc);
  }

  bool get isEpub => mime.contains('epub');
  bool get isPdf => mime.contains('pdf');
  bool get isAudio => mime.startsWith('audio');

  /// Bayt imzosidan format aniqlash (server mime bermasa zaxira).
  static String _sniff(Uint8List b) {
    if (b.length >= 4 &&
        b[0] == 0x25 &&
        b[1] == 0x50 &&
        b[2] == 0x44 &&
        b[3] == 0x46) {
      return 'application/pdf'; // %PDF
    }
    if (b.length >= 2 && b[0] == 0x50 && b[1] == 0x4B) {
      return 'application/epub+zip'; // PK (zip)
    }
    if (b.length >= 3 && b[0] == 0x49 && b[1] == 0x44 && b[2] == 0x33) {
      return 'audio/mpeg'; // ID3
    }
    if (b.length >= 4 &&
        b[0] == 0x52 &&
        b[1] == 0x49 &&
        b[2] == 0x46 &&
        b[3] == 0x46) {
      return 'audio/wav'; // RIFF
    }
    return 'application/octet-stream';
  }
}

/// Audioni to'liq yuklab olmasdan stream qilish uchun kerakli hamma narsa:
/// signed URL + ochilgan DEK + IV. Baytlar bu yerda YO'Q — ularni player
/// `EncryptedStreamAudioSource` orqali HTTP Range bilan bo'lak-bo'lak oladi.
class EncryptedAudioStream {
  final String url;
  final Uint8List key; // xom DEK (32 bayt)
  final String iv; // hex
  final String? mime;

  /// Signed URL eskirganda yangisini olib beradi (null — olib bo'lmadi).
  final Future<String?> Function() refreshUrl;

  const EncryptedAudioStream({
    required this.url,
    required this.key,
    required this.iv,
    required this.refreshUrl,
    this.mime,
  });
}

/// High-level orchestration of the protected-content flow (doc §8).
///
/// **Yangi shartnoma (§8):** `POST /books/:id/content` endi `chapters[]` qaytaradi.
/// E-kitob va bir faylли audio = 1 element (`chapters[0]`).
/// Ko'p bobli audiokitob = bir nechta element (keyingi versiyada treklar UI).
///
/// Hozirgi `fetchFullContent` — bitta `chapters[0]` (birinchi bob) ni yuklab ochadi.
/// Bu e-kitob va oddiy audio uchun to'liq ishlaydi.
/// Qurilma RSA kaliti serverdagi public key bilan mos kelmaganda tashlanadi.
///
/// Sabablari: secure storage kalitni yo'qotgan (Android keystore tozalanishi,
/// ilova backup'dan tiklanishi), yoki qurilma boshqa kalit bilan ro'yxatdan
/// o'tgan. Bu holatda `wrappedKey` ni ochib bo'lmaydi.
class DeviceKeyMismatchException implements Exception {
  const DeviceKeyMismatchException(this.cause);
  final Object cause;
  @override
  String toString() => 'DeviceKeyMismatchException: $cause';
}

class ContentService {
  /// Kalit mos kelmagani aniqlanganda `ServerFailure.code` shu qiymat bo'ladi.
  static const String deviceKeyErrorCode = 'DEVICE_KEY_MISMATCH';

  final ContentRemoteDataSource remoteDataSource;
  final DeviceCryptoService cryptoService;
  final AuthHiveService authHiveService;

  /// Qurilma kalitini yangilab, uni serverda qayta ro'yxatdan o'tkazadi.
  /// `true` qaytarsa — kontentni qayta so'rashga arziydi.
  ///
  /// DI'da `RegisterDeviceUseCase` ga ulanadi; test/offline holatda `null`.
  final Future<bool> Function()? rotateDeviceKey;

  /// Kalit oxirgi marta qachon yangilangani — qayta-qayta yangilanib
  /// ketmasligi uchun.
  DateTime? _lastKeyRotation;

  /// Ikki yangilash orasidagi eng kam vaqt.
  ///
  /// Bitta akkaunt bir nechta qurilmada ishlatilganda muhim: agar server
  /// (xato bilan) foydalanuvchi uchun bitta kalit saqlasa, qurilmalar
  /// navbatma-navbat kalitni yangilab, bir-birini "buzib" cheksiz aylanishga
  /// tushishi mumkin edi. Bu oraliq shu aylanishni to'xtatadi — muammo
  /// serverda bo'lsa, foydalanuvchi tinimsiz qayta yuklanish o'rniga aniq
  /// xato xabarini ko'radi.
  static const Duration _keyRotationCooldown = Duration(minutes: 30);

  ContentService({
    required this.remoteDataSource,
    required this.cryptoService,
    required this.authHiveService,
    this.rotateDeviceKey,
  });

  /// Bepul namuna (preview) — token shart emas.
  Future<Either<Failure, DecryptedContent>> fetchPreview(
    String bookId, {
    required String format,
  }) {
    return _guard(() async {
      final sw = Stopwatch()..start();
      final keys = await remoteDataSource.getPreviewKeys(
        bookId,
        format: format,
      );
      final keysMs = sw.elapsedMilliseconds;
      final cacheKey = format == ContentFormat.ebook
          ? DecryptedContentCache.onlineKey(
              bookId,
              format,
              keys.url,
              keys.iv,
              kind: 'preview',
            )
          : null;
      final cached = cacheKey == null
          ? null
          : DecryptedContentCache.instance.get(cacheKey);
      if (cached != null) {
        PerfTrace.log(
          'content($format preview): keys ${keysMs}ms, bytes from RAM cache',
        );
        return DecryptedContent.fromBytes(cached, keys.mime);
      }
      final encrypted = await remoteDataSource.downloadEncrypted(keys.url);
      final downloadMs = sw.elapsedMilliseconds;
      final bytes = await compute(_decryptWithBase64Key, (
        encrypted,
        keys.key,
        keys.iv,
      ));
      if (cacheKey != null) DecryptedContentCache.instance.put(cacheKey, bytes);
      PerfTrace.log(
        'content($format preview): keys ${keysMs}ms, '
        'download ${downloadMs - keysMs}ms (${encrypted.length ~/ 1024}KB), '
        'decrypt ${sw.elapsedMilliseconds - downloadMs}ms',
      );
      return DecryptedContent.fromBytes(bytes, keys.mime);
    });
  }

  bool _isDeviceError(Failure f) {
    if (f is! ServerFailure) return false;
    if (f.code == deviceKeyErrorCode) return true;
    final code = (f.code ?? '').toUpperCase();
    if (code.contains('DEVICE')) return true;
    final msg = f.message.toLowerCase();
    // "Kontent tayyor emas yoki topilmadi" (404) — kitobda shu format fayli
    // yo'q, qurilma kaliti bilan bog'liq emas. Ilgari bu ham kalit xatosi
    // deb olinib, qurilma kaliti qayta yaratilardi → oldin yuklab olingan
    // BARCHA kitoblarning kalitlari ochilmay qolardi.
    final deviceWord =
        msg.contains('device') ||
        msg.contains('qurilma') ||
        msg.contains('қурилма') ||
        msg.contains('устройств');
    final contentMissing =
        f.statusCode == 404 &&
        !deviceWord &&
        (msg.contains('kontent') ||
            msg.contains('контент') ||
            msg.contains('content'));
    if (contentMissing) return false;
    return f.statusCode == 404 || f.statusCode == 400 || deviceWord;
  }

  /// To'liq kontent — Bearer + kirish huquqi + qurilma RSA kaliti.
  Future<Either<Failure, DecryptedContent>> fetchFullContent(
    String bookId, {
    required String format,
    int chapterIndex = 0,
    bool allowKeyRecovery = true,
  }) {
    return _withKeyRecovery(
      () => _fetchFullContentOnce(
        bookId,
        format: format,
        chapterIndex: chapterIndex,
      ),
      allowKeyRecovery: allowKeyRecovery,
    );
  }

  /// Bepul audio namunani STREAM qilish uchun ma'lumot (fayl yuklanmaydi).
  Future<Either<Failure, EncryptedAudioStream>> fetchPreviewAudioStream(
    String bookId,
  ) {
    return _guard(() async {
      final keys = await remoteDataSource.getPreviewKeys(
        bookId,
        format: ContentFormat.audio,
      );
      return EncryptedAudioStream(
        url: keys.url,
        key: base64Decode(keys.key),
        iv: keys.iv,
        mime: keys.mime,
        refreshUrl: () async {
          try {
            final fresh = await remoteDataSource.getPreviewKeys(
              bookId,
              format: ContentFormat.audio,
            );
            return fresh.url;
          } catch (_) {
            return null;
          }
        },
      );
    });
  }

  /// Allaqachon olingan bob ma'lumotidan ([chapter]: signed URL + o'ralgan
  /// kalit) stream yasaydi — `/content` qayta chaqirilmaydi. Kalit ochilmasa
  /// `Left` qaytadi; chaqiruvchi [fetchFullAudioStream]ga (kalitni tiklash
  /// bilan) qaytishi kerak.
  Future<Either<Failure, EncryptedAudioStream>> audioStreamForChapter(
    String bookId,
    ChapterModel chapter, {
    required int chapterIndex,
  }) {
    return _guard(() => _streamFromChapter(bookId, chapter, chapterIndex));
  }

  Future<EncryptedAudioStream> _streamFromChapter(
    String bookId,
    ChapterModel chapter,
    int chapterIndex,
  ) async {
    if (chapter.wrappedKey.isEmpty) {
      throw ApiException(message: 'Kontent kaliti topilmadi');
    }
    final Uint8List dek;
    try {
      dek = await cryptoService.unwrapKey(chapter.wrappedKey);
    } catch (e) {
      throw DeviceKeyMismatchException(e);
    }
    return EncryptedAudioStream(
      url: chapter.url,
      key: dek,
      iv: chapter.iv,
      mime: chapter.mime,
      // Fayl (DEK/IV) o'zgarmaydi — faqat yangi imzolangan URL kerak.
      refreshUrl: () async {
        try {
          final fresh = await _fetchChapter(
            bookId,
            format: ContentFormat.audio,
            chapterIndex: chapterIndex,
          );
          return fresh.url;
        } catch (_) {
          return null;
        }
      },
    );
  }

  /// To'liq audio bobini STREAM qilish uchun ma'lumot (fayl yuklanmaydi) —
  /// Bearer + kirish huquqi + qurilma RSA kaliti, xuddi [fetchFullContent] kabi.
  Future<Either<Failure, EncryptedAudioStream>> fetchFullAudioStream(
    String bookId, {
    int chapterIndex = 0,
    bool allowKeyRecovery = true,
  }) {
    return _withKeyRecovery(
      () => _guard(() async {
        final chapter = await _fetchChapter(
          bookId,
          format: ContentFormat.audio,
          chapterIndex: chapterIndex,
        );
        return _streamFromChapter(bookId, chapter, chapterIndex);
      }),
      allowKeyRecovery: allowKeyRecovery,
    );
  }

  /// Qurilma kaliti mos kelmasa — kalitni yangilab, [once]'ni bir marta qayta
  /// chaqiradi.
  Future<Either<Failure, T>> _withKeyRecovery<T>(
    Future<Either<Failure, T>> Function() once, {
    required bool allowKeyRecovery,
  }) async {
    final first = await once();

    final needsRecovery = first.fold(_isDeviceError, (_) => false);
    if (!needsRecovery || !allowKeyRecovery || rotateDeviceKey == null) {
      return first;
    }

    final last = _lastKeyRotation;
    if (last != null &&
        DateTime.now().difference(last) < _keyRotationCooldown) {
      debugPrint(
        '🔑 Kalit yaqinda yangilangan — qayta yangilamaymiz '
        "(server tomonda muammo bo'lishi mumkin)",
      );
      return first;
    }

    debugPrint(
      '🔑 Qurilma kaliti mos emas yoki topilmadi — yangilab, qayta urinamiz',
    );
    _lastKeyRotation = DateTime.now();
    bool rotated = false;
    try {
      rotated = await rotateDeviceKey!();
    } catch (e) {
      debugPrint("🔑 Kalitni yangilab bo'lmadi: $e");
    }
    if (!rotated) return first;

    return once();
  }

  /// `POST /books/:id/content` → so'ralgan bob (URL + o'ralgan kalit + IV).
  Future<ChapterModel> _fetchChapter(
    String bookId, {
    required String format,
    required int chapterIndex,
    void Function(ContentResponseModel response)? onResponse,
  }) async {
    final deviceId = authHiveService.getDeviceId();
    final response = await remoteDataSource.getFullContent(
      bookId,
      deviceId: deviceId,
      format: format,
    );

    if (response.chapters.isEmpty) {
      throw ApiException(message: 'Kontent topilmadi (chapters bo\'sh)');
    }

    if (chapterIndex < 0 || chapterIndex >= response.chapters.length) {
      throw ApiException(message: 'Bob topilmadi');
    }

    final chapter = response.chapters[chapterIndex];

    if (chapter.wrappedKey.isEmpty) {
      throw ApiException(message: 'Kontent kaliti topilmadi');
    }
    onResponse?.call(response);
    return chapter;
  }

  Future<Either<Failure, DecryptedContent>> _fetchFullContentOnce(
    String bookId, {
    required String format,
    int chapterIndex = 0,
  }) {
    return _guard(() async {
      final sw = Stopwatch()..start();
      List<TocEntryModel> toc = const [];
      final chapter = await _fetchChapter(
        bookId,
        format: format,
        chapterIndex: chapterIndex,
        onResponse: (r) => toc = r.toc,
      );
      final contentMs = sw.elapsedMilliseconds;

      // Sessiya ichida shu fayl (yo'l + IV) allaqachon ochilgan bo'lsa —
      // `/content` (kirish huquqi) baribir tekshirildi, faqat yuklash va
      // deshifrlash o'tkazib yuboriladi.
      final cacheKey = format == ContentFormat.ebook
          ? DecryptedContentCache.onlineKey(
              bookId,
              format,
              chapter.url,
              chapter.iv,
              chapterIndex: chapterIndex,
            )
          : null;
      final cached = cacheKey == null
          ? null
          : DecryptedContentCache.instance.get(cacheKey);
      if (cached != null) {
        PerfTrace.log(
          'content($format): /content ${contentMs}ms, bytes from RAM cache',
        );
        return DecryptedContent.fromBytes(cached, chapter.mime, toc: toc);
      }

      // DEK ochish (secure storage + RSA, isolate) va faylni yuklash bir-biriga
      // bog'liq emas — PARALLEL. Kalit xatosi ustuvor qoladi (avval DEK
      // kutiladi → kalitni tiklash yo'li o'zgarmaydi).
      final dekFuture = cryptoService.unwrapKey(chapter.wrappedKey);
      final downloadFuture = remoteDataSource.downloadEncrypted(chapter.url);
      // Biri xato bilan tugab, ikkinchisi kutilmay qolsa — "unhandled" bo'lmasin.
      unawaited(dekFuture.then((_) {}, onError: (_) {}));
      unawaited(downloadFuture.then((_) {}, onError: (_) {}));

      final Uint8List dek;
      try {
        dek = await dekFuture;
      } catch (e) {
        throw DeviceKeyMismatchException(e);
      }
      final encrypted = await downloadFuture;
      final downloadMs = sw.elapsedMilliseconds;
      final bytes = await compute(_decryptWithRawKey, (
        encrypted,
        dek,
        chapter.iv,
      ));
      if (cacheKey != null) DecryptedContentCache.instance.put(cacheKey, bytes);
      PerfTrace.log(
        'content($format): /content ${contentMs}ms, '
        'key+download ${downloadMs - contentMs}ms '
        '(${encrypted.length ~/ 1024}KB), '
        'decrypt ${sw.elapsedMilliseconds - downloadMs}ms',
      );
      return DecryptedContent.fromBytes(bytes, chapter.mime, toc: toc);
    });
  }

  /// To'liq kontent javobini (barcha chapters metadata) qaytaradi —
  /// offline yuklab olish uchun.
  Future<Either<Failure, ContentResponseModel>> getFullContentResponse(
    String bookId, {
    required String format,
    bool allowKeyRecovery = true,
  }) async {
    final first = await _guard(() async {
      final deviceId = authHiveService.getDeviceId();
      return remoteDataSource.getFullContent(
        bookId,
        deviceId: deviceId,
        format: format,
      );
    });

    final needsRecovery = first.fold(_isDeviceError, (_) => false);
    if (!needsRecovery || !allowKeyRecovery || rotateDeviceKey == null) {
      return first;
    }

    final last = _lastKeyRotation;
    if (last != null &&
        DateTime.now().difference(last) < _keyRotationCooldown) {
      return first;
    }

    _lastKeyRotation = DateTime.now();
    bool rotated = false;
    try {
      rotated = await rotateDeviceKey!();
    } catch (_) {}
    if (!rotated) return first;

    return _guard(() async {
      final deviceId = authHiveService.getDeviceId();
      return remoteDataSource.getFullContent(
        bookId,
        deviceId: deviceId,
        format: format,
      );
    });
  }

  /// Faol litsenziyalar (doc §8) — `GET /licenses/me`.
  Future<Either<Failure, List<LicenseModel>>> getLicenses() =>
      _guard(() => remoteDataSource.getMyLicenses());

  Future<Either<Failure, T>> _guard<T>(Future<T> Function() action) async {
    try {
      return Right(await action());
    } on ApiException catch (e) {
      return Left(
        ServerFailure(
          message: e.message,
          statusCode: e.statusCode,
          code: e.code,
          data: e.data,
        ),
      );
    } on DeviceKeyMismatchException catch (e) {
      debugPrint('🔑 Kontent kaliti ochilmadi: ${e.cause}');
      return Left(
        ServerFailure(
          message: LocaleKeys.errors_content_key_failed.tr(),
          code: deviceKeyErrorCode,
        ),
      );
    } catch (e, st) {
      // Ilgari bu yerda xato butunlay yutilardi (`catch (_)`) va sabab
      // hech qayerda qolmasdi — shuning uchun backend logi toza bo'lsa ham
      // foydalanuvchi "Kutilmagan xatolik" ko'rardi.
      debugPrint('❌ ContentService xatosi: $e\n$st');
      return Left(ServerFailure(message: LocaleKeys.errors_unexpected.tr()));
    }
  }
}

// ── isolate entries (AES katta fayllarda UI'ni bloklamasligi uchun) ───────────

Uint8List _decryptWithBase64Key((Uint8List, String, String) args) {
  return DeviceCryptoService.decryptWithBase64Key(
    data: args.$1,
    keyBase64: args.$2,
    ivHex: args.$3,
  );
}

Uint8List _decryptWithRawKey((Uint8List, Uint8List, String) args) {
  return DeviceCryptoService.aesCtrDecrypt(
    data: args.$1,
    key: args.$2,
    ivHex: args.$3,
  );
}
