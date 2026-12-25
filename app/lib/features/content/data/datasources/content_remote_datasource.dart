import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';

import '../../../../core/errors/api_exception.dart';
import '../../../../core/network/dio_client.dart';
import '../models/content_keys_model.dart';
import '../models/license_model.dart';

/// Foydalanuvchi yuklashni to'xtatdi (pauza yoki bekor qilish).
class DownloadCancelledException implements Exception {
  const DownloadCancelledException();
}

/// Encrypted content endpoints (MOBILE_FLUTTER doc §8).
abstract class ContentRemoteDataSource {
  /// Bepul namuna — ochiq, token shart emas.
  /// Javob: `{ url, key, iv, algo, expiresIn, mime }`.
  Future<PreviewKeysModel> getPreviewKeys(
    String bookId, {
    required String format,
  });

  /// To'liq kontent — Bearer + purchase/subscription + qurilma RSA kaliti.
  /// Yangi shartnoma (§8): javob `{ algo, expiresAt, urlExpiresIn, chapters: [...] }`.
  Future<ContentResponseModel> getFullContent(
    String bookId, {
    required String deviceId,
    required String format,
  });

  /// Shifrlangan baytlarni R2/CDN'dan to'g'ridan-to'g'ri yuklab olish.
  Future<Uint8List> downloadEncrypted(
    String url, {
    void Function(int received, int total)? onProgress,
  });

  /// Shifrlangan faylni [target]ga yuklaydi — DAVOM ETTIRILADIGAN:
  /// baytlar `<target>.part`ga yoziladi; tarmoq uzilsa yoki ilova qayta
  /// ochilsa keyingi chaqiruv `Range` bilan qolgan qismini oladi. Tugagach
  /// `.part` [target]ga aylanadi. [onProgress] — jami yuklangan / jami hajm.
  /// [isCancelled] true qaytarsa yuklash to'xtaydi ([DownloadCancelledException]),
  /// `.part` saqlanib qoladi (pauza) — o'chirish chaqiruvchining ishi.
  Future<void> downloadToFile(
    String url,
    File target, {
    void Function(int received, int total)? onProgress,
    bool Function()? isCancelled,
  });

  /// Faol offline litsenziyalar (doc §8) — `GET /licenses/me`.
  Future<List<LicenseModel>> getMyLicenses();
}

class ContentRemoteDataSourceImpl implements ContentRemoteDataSource {
  final DioClient dioClient;

  ContentRemoteDataSourceImpl(this.dioClient);

  Map<String, dynamic> _unwrap(dynamic responseData) {
    if (responseData is Map<String, dynamic>) {
      final data = responseData['data'];
      if (data is Map<String, dynamic>) return data;
    }
    throw ApiException(message: "Response bo'sh");
  }

  @override
  Future<PreviewKeysModel> getPreviewKeys(
    String bookId, {
    required String format,
  }) async {
    try {
      final response = await dioClient.get(
        url: '/api/v1/books/$bookId/preview',
        queryParams: {'format': format},
      );
      return PreviewKeysModel.fromJson(_unwrap(response.data));
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<ContentResponseModel> getFullContent(
    String bookId, {
    required String deviceId,
    required String format,
  }) async {
    try {
      final response = await dioClient.post(
        url: '/api/v1/books/$bookId/content',
        data: {'deviceId': deviceId, 'format': format},
      );
      return ContentResponseModel.fromJson(_unwrap(response.data));
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<void> downloadToFile(
    String url,
    File target, {
    void Function(int received, int total)? onProgress,
    bool Function()? isCancelled,
  }) async {
    final part = File('${target.path}.part');
    // `.part` qaysi server fayliga tegishli: ETag + to'liq hajm. Davom
    // ettirishda mos kelmasa (admin faylni almashtirgan) — noldan. Avval
    // tekshiruv yo'q edi: eski `.part` ga yangi faylning dumi ulanib, bob
    // buzilgan ovoz bilan saqlanardi.
    final meta = File('${target.path}.part.meta');
    ({String? etag, int? total})? readMeta() {
      try {
        if (!meta.existsSync()) return null;
        final lines = meta.readAsLinesSync();
        return (
          etag: lines.isNotEmpty && lines[0].isNotEmpty ? lines[0] : null,
          total: lines.length > 1 ? int.tryParse(lines[1]) : null,
        );
      } catch (_) {
        return null;
      }
    }

    void resetPart() {
      if (part.existsSync()) part.deleteSync();
      if (meta.existsSync()) meta.deleteSync();
    }

    final client = HttpClient()
      ..connectionTimeout = const Duration(seconds: 30);
    bool cancelled() => isCancelled?.call() ?? false;
    // Pauza/bekor qilish ulanish "qotib" qolganda ham (bo'lak ham, xato ham
    // kelmayotganda) darhol ishlasin: so'rov majburan uziladi.
    final watchdog = isCancelled == null
        ? null
        : Timer.periodic(const Duration(milliseconds: 400), (_) {
            if (cancelled()) client.close(force: true);
          });
    try {
      var attempts = 0;
      while (true) {
        if (isCancelled?.call() ?? false) {
          throw const DownloadCancelledException();
        }
        var have = part.existsSync() ? part.lengthSync() : 0;
        final known = have > 0 ? readMeta() : null;
        if (have > 0 && known == null) {
          // Qaysi faylga tegishli ekani noma'lum (eski versiya) — xavfsiz yo'l.
          resetPart();
          have = 0;
        }
        try {
          final request = await client.getUrl(Uri.parse(url));
          if (have > 0) {
            request.headers.set(HttpHeaders.rangeHeader, 'bytes=$have-');
            final etag = known?.etag;
            if (etag != null) {
              request.headers.set(HttpHeaders.ifMatchHeader, etag);
            }
          }
          final response = await request.close();
          final status = response.statusCode;
          int offset;
          if (status == HttpStatus.partialContent) {
            offset = have; // davom
            final total = _totalFromContentRange(
              response.headers.value('content-range'),
            );
            final etag = response.headers.value(HttpHeaders.etagHeader);
            final changed =
                (known?.total != null &&
                    total != null &&
                    known!.total != total) ||
                (known?.etag != null && etag != null && known!.etag != etag);
            if (changed) {
              await response.drain<void>();
              resetPart();
              continue;
            }
          } else if (status == HttpStatus.ok) {
            offset = 0; // server Range'ni tushunmadi — boshidan
            resetPart();
          } else if (status == HttpStatus.requestedRangeNotSatisfiable ||
              status == HttpStatus.preconditionFailed) {
            // .part to'liq/buzuq yoki server fayli o'zgargan (If-Match) — boshidan
            await response.drain<void>();
            resetPart();
            continue;
          } else {
            await response.drain<void>();
            throw ApiException(
              message: 'Kontent yuklab olinmadi (HTTP $status)',
              statusCode: status,
            );
          }
          final total = status == HttpStatus.partialContent
              ? (_totalFromContentRange(
                      response.headers.value('content-range'),
                    ) ??
                    (response.contentLength >= 0
                        ? offset + response.contentLength
                        : 0))
              : (response.contentLength >= 0 ? response.contentLength : 0);
          if (offset == 0) {
            try {
              meta.writeAsStringSync(
                '${response.headers.value(HttpHeaders.etagHeader) ?? ''}\n'
                '$total',
              );
            } catch (_) {}
          }
          final sink = part.openWrite(mode: FileMode.append);
          var received = offset;
          try {
            // 30 s davomida bitta bayt ham kelmasa — qotgan ulanish, qayta
            // urinamiz (qolgan joyidan).
            await for (final chunk in response.timeout(_stallTimeout)) {
              if (isCancelled?.call() ?? false) {
                throw const DownloadCancelledException();
              }
              sink.add(chunk);
              received += chunk.length;
              onProgress?.call(received, total);
            }
          } finally {
            await sink.flush();
            await sink.close();
          }
          if (total > 0 && received < total) {
            // Ulanish jimgina yopildi — xato kabi qayta uriniladi.
            throw const HttpException('Yuklash to\'liq tugamadi');
          }
          if (target.existsSync()) target.deleteSync();
          part.renameSync(target.path);
          if (meta.existsSync()) meta.deleteSync();
          return;
        } on DownloadCancelledException {
          rethrow;
        } on ApiException {
          rethrow;
        } catch (e) {
          // Foydalanuvchi to'xtatdi — watchdog ulanishni uzgan.
          if (cancelled()) throw const DownloadCancelledException();
          if (e is! IOException && e is! TimeoutException && e is! StateError) {
            rethrow;
          }
          // Tarmoq uzildi / qotdi — .part saqlanib qoladi, qolganidan davom etamiz.
          if (attempts >= 8) {
            throw ApiException(message: 'Yuklab olishda tarmoq xatosi: $e');
          }
          attempts++;
          await Future<void>.delayed(Duration(seconds: attempts));
        }
      }
    } finally {
      watchdog?.cancel();
      client.close(force: true);
    }
  }

  static const Duration _stallTimeout = Duration(seconds: 30);

  /// `bytes 100-199/5000` → 5000.
  static int? _totalFromContentRange(String? header) {
    if (header == null) return null;
    final slash = header.lastIndexOf('/');
    if (slash < 0) return null;
    return int.tryParse(header.substring(slash + 1).trim());
  }

  @override
  Future<Uint8List> downloadEncrypted(
    String url, {
    void Function(int received, int total)? onProgress,
  }) async {
    try {
      // Signed URL — alohida toza Dio (Authorization/x-lang yubormaslik uchun).
      final dio = Dio(
        BaseOptions(
          responseType: ResponseType.bytes,
          connectTimeout: const Duration(seconds: 30),
          receiveTimeout: const Duration(minutes: 5),
        ),
      );
      final response = await dio.get<List<int>>(
        url,
        onReceiveProgress: onProgress,
      );
      final data = response.data;
      if (data == null) throw ApiException(message: 'Kontent yuklab olinmadi');
      // ResponseType.bytes da Dio Uint8List beradi — qayta nusxalamaymiz.
      return data is Uint8List ? data : Uint8List.fromList(data);
    } on DioException catch (e) {
      throw ApiException.fromDioError(e);
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<List<LicenseModel>> getMyLicenses() async {
    try {
      final response = await dioClient.get(url: '/api/v1/licenses/me');
      final raw = response.data;
      final data = raw is Map<String, dynamic> ? raw['data'] : null;
      if (data is List) {
        return data
            .whereType<Map<String, dynamic>>()
            .map(LicenseModel.fromJson)
            .toList();
      }
      return const [];
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }
}
