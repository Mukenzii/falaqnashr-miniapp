import 'dart:io';

import 'package:dartz/dartz.dart';
import 'package:flutter/foundation.dart';
import 'package:hive/hive.dart';
import 'package:path_provider/path_provider.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/errors/failures.dart';
import '../../../core/services/device_crypto_service.dart';
import '../../../core/storage/auth_hive_service.dart';
import '../data/datasources/content_remote_datasource.dart';
import '../data/models/content_keys_model.dart';
import '../data/models/offline_entry.dart';
import 'content_service.dart' show ContentFormat, DecryptedContent;
import 'decrypted_content_cache.dart';
import 'perf_trace.dart';

/// Yuklab olingan audio bobini STREAM qilib o'ynatish uchun: diskdagi
/// shifrlangan fayl + ochilgan DEK + IV (baytlar xotiraga to'liq o'qilmaydi).
class OfflineAudioFile {
  final File file;
  final Uint8List key; // xom DEK (32 bayt)
  final String iv; // hex
  final String? mime;

  const OfflineAudioFile({
    required this.file,
    required this.key,
    required this.iv,
    this.mime,
  });
}

/// Offline yuklab olish (doc §8): to'liq kontentni shifrlangan holda diskka
/// saqlaydi, ochishda RSA-unwrap + AES-CTR bilan **xotirada** deshifrlaydi
/// (deshifrlangan baytlar diskka YOZILMAYDI). `expiresAt` (≈30 kun) ichida
/// internetsiz ochiladi; muddati tugasa qayta yuklab olinadi.
class OfflineDownloadService {
  static const String boxName = 'offline_downloads';

  final ContentRemoteDataSource remoteDataSource;
  final DeviceCryptoService cryptoService;
  final AuthHiveService authHiveService;

  Box? _box;

  /// Map of `bookId_format` to progress percentage (0.0 to 1.0)
  final ValueNotifier<Map<String, double>> downloadProgressNotifier =
      ValueNotifier<Map<String, double>>({});

  /// Map of `bookId_format` to total size in bytes
  final ValueNotifier<Map<String, int>> downloadSizeNotifier =
      ValueNotifier<Map<String, int>>({});

  OfflineDownloadService({
    required this.remoteDataSource,
    required this.cryptoService,
    required this.authHiveService,
  });

  // ── Bob yuklashni boshqarish (pauza / bekor qilish) ───────────────────────
  // Kalitlar — [chapterProgressKey]. Holat servisda: boblar oynasi yopilib
  // qayta ochilsa ham saqlanadi.

  /// Yuklash to'xtatildi, hech narsa yuklanmadi — xato emas (toast kerak emas).
  static const String stoppedCode = 'DOWNLOAD_STOPPED';

  static bool isStopped(Failure f) =>
      f is ServerFailure && f.code == stoppedCode;

  /// "Barchasini yuklash" navbatida kutayotgan boblar.
  final ValueNotifier<Set<String>> queuedChaptersNotifier =
      ValueNotifier<Set<String>>({});

  /// Pauzadagi boblar: `.part` diskda qoladi, keyingi yuklash davom ettiradi.
  final ValueNotifier<Set<String>> pausedChaptersNotifier =
      ValueNotifier<Set<String>>({});

  /// Hozir yuklanayotgan bobni to'xtatish so'rovlari: true — bekor qilish
  /// (`.part` o'chiriladi), false — pauza.
  final Map<String, bool> _stops = {};

  void _setQueued(Set<String> v) => queuedChaptersNotifier.value = v;
  void _setPaused(Set<String> v) => pausedChaptersNotifier.value = v;

  bool _isActive(String key) => downloadProgressNotifier.value.containsKey(key);

  /// Bobni pauza qiladi (yuklanayotgan yoki navbatdagi). Keyin bob yoki
  /// "Barchasini yuklash" bosilsa qolgan joyidan davom etadi.
  void pauseChapter(String bookId, String format, int order) {
    final key = chapterProgressKey(bookId, format, order);
    final queued = queuedChaptersNotifier.value.contains(key);
    if (!queued && !_isActive(key)) return;
    if (_isActive(key)) _stops[key] = false;
    _setQueued(queuedChaptersNotifier.value.difference({key}));
    _setPaused({...pausedChaptersNotifier.value, key});
  }

  /// Bob yuklashini bekor qiladi: navbatdan olinadi, chala fayl o'chiriladi.
  Future<void> cancelChapter(String bookId, String format, int order) async {
    final key = chapterProgressKey(bookId, format, order);
    _setQueued(queuedChaptersNotifier.value.difference({key}));
    _setPaused(pausedChaptersNotifier.value.difference({key}));
    if (_isActive(key)) {
      _stops[key] = true; // `.part` yuklash to'xtagach o'chiriladi
    } else {
      await _deletePart('${bookId}_${format}_ch_$order.enc');
    }
  }

  /// Kitobning yuklanayotgan va navbatdagi hamma boblarini pauza qiladi.
  void pauseAll(String bookId, String format, Iterable<int> orders) {
    for (final o in orders) {
      pauseChapter(bookId, format, o);
    }
  }

  /// Kitobning yuklanayotgan, navbatdagi va pauzadagi boblarini bekor qiladi.
  Future<void> cancelAll(
    String bookId,
    String format,
    Iterable<int> orders,
  ) async {
    for (final o in orders) {
      final key = chapterProgressKey(bookId, format, o);
      if (queuedChaptersNotifier.value.contains(key) ||
          pausedChaptersNotifier.value.contains(key) ||
          _isActive(key)) {
        await cancelChapter(bookId, format, o);
      }
    }
  }

  Future<void> _deletePart(String fileName) async {
    await _deleteFile('$fileName.part');
    await _deleteFile('$fileName.part.meta');
  }

  /// Bob hozir yuklanmoqdami (navbatda yoki alohida) — ikkinchi yuklash
  /// o'sha `.part`ga parallel yozib, faylni buzmasin.
  bool _isDownloading(String key) =>
      _isActive(key) || _inFlightChapters.containsKey(key);

  /// Yuklangan bobni yozuvga qo'shadi. Yozuv HAR SAFAR diskdagi joriy
  /// holatdan o'qiladi (navbat va alohida yuklash bir-birining boblarini
  /// o'chirib yubormasin); o'qish va yozish orasida `await` yo'q. Muddati
  /// o'tgan yozuv tashlanadi — yangi kalit bilan noldan boshlanadi.
  Future<OfflineEntry> _saveChapter({
    required String bookId,
    required String format,
    required OfflineChapter chapter,
    required int totalChapters,
    required String title,
    String? author,
    String? coverUrl,
    DateTime? expiresAt,
    List<TocEntryModel>? toc,
  }) async {
    final old = entry(bookId, format);
    final fresh = old == null || old.isExpired;
    final list = <OfflineChapter>[
      if (!fresh)
        for (final c in old.chapters)
          if (c.order != chapter.order) c,
      chapter,
    ]..sort((a, b) => a.order.compareTo(b.order));
    final e = OfflineEntry(
      bookId: bookId,
      format: format,
      fileName: list.first.fileName,
      wrappedKey: list.first.wrappedKey,
      iv: list.first.iv,
      mime: list.first.mime,
      expiresAt:
          expiresAt ??
          (fresh
              ? DateTime.now().add(const Duration(days: 30))
              : old.expiresAt),
      title: title,
      author: author,
      coverUrl: coverUrl,
      sizeBytes: list.fold(0, (sum, ch) => sum + ch.sizeBytes),
      downloadedAt: fresh ? DateTime.now() : old.downloadedAt,
      chapters: list,
      toc: toc ?? old?.toc ?? const [],
      isFullyDownloaded: list.length >= totalChapters,
    );
    final put = _b.put(e.key, e.toMap());
    // Eski (muddati o'tgan) yozuvning boshqa boblari endi hech narsaga
    // bog'lanmagan — diskda qolib ketmasin.
    if (fresh && old != null) {
      for (final c in old.chapters) {
        if (c.fileName != chapter.fileName) await _deleteFile(c.fileName);
      }
    }
    await put;
    return e;
  }

  Future<void> init() async {
    _box = await Hive.openBox(boxName);
  }

  Box get _b {
    final b = _box;
    if (b == null) throw StateError('OfflineDownloadService init qilinmagan');
    return b;
  }

  // ── So'rovsiz (sync) holatlar ──────────────────────────────────────────────

  OfflineEntry? entry(String bookId, String format) {
    final raw = _b.get(OfflineEntry.makeKey(bookId, format));
    if (raw is! Map) return null;
    return OfflineEntry.fromMap(Map<String, dynamic>.from(raw));
  }

  /// Format yuklab olinganmi va muddati o'tmaganmi.
  bool isDownloaded(String bookId, String format) {
    final e = entry(bookId, format);
    return e != null && !e.isExpired;
  }

  bool isBookDownloaded(String bookId) =>
      isDownloaded(bookId, ContentFormat.ebook) ||
      isDownloaded(bookId, ContentFormat.audio);

  /// Kitobning yuklab olingan formatlari jami hajmi (bayt).
  int bookSizeBytes(String bookId) {
    var sum = 0;
    for (final f in [ContentFormat.ebook, ContentFormat.audio]) {
      final e = entry(bookId, f);
      if (e != null && !e.isExpired) sum += e.sizeBytes;
    }
    return sum;
  }

  /// "Downloaded" tab uchun — har kitobdan bitta yozuv (muddati o'tmagan).
  List<OfflineEntry> downloadedBooks() {
    final byBook = <String, OfflineEntry>{};
    for (final raw in _b.values) {
      if (raw is! Map) continue;
      final e = OfflineEntry.fromMap(Map<String, dynamic>.from(raw));
      if (e.isExpired) continue;
      // EBOOK ustun (muqova/sarlavha bir xil — farqi format)
      final existing = byBook[e.bookId];
      if (existing == null || e.format == ContentFormat.ebook) {
        byBook[e.bookId] = e;
      }
    }
    final list = byBook.values.toList()
      ..sort((a, b) => b.downloadedAt.compareTo(a.downloadedAt));
    return list;
  }

  // ── Yuklab olish ───────────────────────────────────────────────────────────

  /// Chapter yuklab olinganmi.
  bool isChapterDownloaded(String bookId, String format, int order) {
    final e = entry(bookId, format);
    if (e == null || e.isExpired) return false;

    if (e.chapters.isEmpty) {
      // Legacy check: faqat 1-bob yuklangan bo'ladi
      return order == 0 && isDownloaded(bookId, format);
    }

    return e.chapters.any((c) => c.order == order);
  }

  // ── Yuklab olish ───────────────────────────────────────────────────────────

  Future<Either<Failure, OfflineEntry>> download({
    required String bookId,
    required String format,
    required String title,
    String? author,
    String? coverUrl,
    void Function(int received, int total)? onProgress,
  }) {
    final downloadKey = '${bookId}_$format';
    // Shu kitob/format allaqachon yuklanmoqda (pleyerdan chiqib qayta
    // kirilganda sahifadagi `_downloading` bayrog'i yo'qoladi) — ikkinchi
    // parallel yuklash bir xil fayllarga yozib, ularni buzardi. Joriy
    // yuklash natijasini kutamiz (foiz [downloadProgressNotifier]da).
    final running = _inFlightDownloads[downloadKey];
    if (running != null) return running;
    final future = _downloadOnce(
      bookId: bookId,
      format: format,
      title: title,
      author: author,
      coverUrl: coverUrl,
      onProgress: onProgress,
      downloadKey: downloadKey,
    );
    _inFlightDownloads[downloadKey] = future;
    future.whenComplete(() => _inFlightDownloads.remove(downloadKey));
    return future;
  }

  final Map<String, Future<Either<Failure, OfflineEntry>>> _inFlightDownloads =
      {};

  Future<Either<Failure, OfflineEntry>> _downloadOnce({
    required String bookId,
    required String format,
    required String title,
    String? author,
    String? coverUrl,
    void Function(int received, int total)? onProgress,
    required String downloadKey,
  }) {
    return _guard(() async {
      final deviceId = authHiveService.getDeviceId();

      final response = await remoteDataSource.getFullContent(
        bookId,
        deviceId: deviceId,
        format: format,
      );

      if (response.isEmpty) {
        throw ApiException(message: 'Kontent topilmadi (chapters bo\'sh)');
      }

      // Allaqachon yuklangan boblar qayta yuklanmaydi (pauza/bekordan keyin
      // "Barchasini yuklash" faqat qolganlarini oladi).
      // Muddati o'tgan yuklama hisobga olinmaydi — hammasi yangi kalit bilan
      // qayta yuklanadi.
      final old = entry(bookId, format);
      final reusable = old != null && !old.isExpired;
      final orders = {
        if (reusable)
          for (final ch in response.chapters) ch.order,
      };
      final downloadedChapters = <OfflineChapter>[
        for (final ch in old?.chapters ?? const <OfflineChapter>[])
          if (orders.contains(ch.order)) ch,
      ];
      final have = {for (final ch in downloadedChapters) ch.order};
      String keyOf(ChapterModel ch) =>
          chapterProgressKey(bookId, format, ch.order);
      // Alohida yuklanayotgan bob navbatga olinmaydi (bitta `.part` ga ikki
      // yuklash yozib, faylni buzardi) — u o'zi tugaydi va yozuvga qo'shiladi.
      final pending = [
        for (final ch in response.chapters)
          if (!have.contains(ch.order) && !_isDownloading(keyOf(ch))) ch,
      ];

      // Navbat: "Barchasini yuklash" pauzadagilarni ham davom ettiradi.
      final pendingKeys = {for (final ch in pending) keyOf(ch)};
      _stops.removeWhere((k, _) => pendingKeys.contains(k));
      _setPaused(pausedChaptersNotifier.value.difference(pendingKeys));
      _setQueued({...queuedChaptersNotifier.value, ...pendingKeys});

      // Initialize progress
      downloadProgressNotifier.value = Map.from(downloadProgressNotifier.value)
        ..[downloadKey] = 0.0;

      try {
        for (var i = 0; i < pending.length; i++) {
          final chapter = pending[i];
          final key = keyOf(chapter);
          // Navbatdan olingan (pauza / bekor qilindi) — o'tkazib yuboramiz.
          if (!queuedChaptersNotifier.value.contains(key)) continue;
          _setQueued(queuedChaptersNotifier.value.difference({key}));
          if (chapter.wrappedKey.isEmpty) {
            throw ApiException(
              message: 'Kontent kaliti topilmadi (bob: ${chapter.order})',
            );
          }

          // Dio har tarmoq bo'lagida (soniyasiga yuzlab marta) chaqiradi —
          // notifier'lar faqat butun foiz o'zgarganda yangilanadi, aks holda
          // har safar Map nusxalanib, tinglovchi sahifalar qayta qurilardi.
          var lastPercent = -1;
          final dir = await _offlineDir();
          final fileName = '${bookId}_${format}_ch_${chapter.order}.enc';
          final file = File('${dir.path}/$fileName');

          downloadProgressNotifier.value = Map.from(
            downloadProgressNotifier.value,
          )..[key] = 0.0;
          // To'g'ridan-to'g'ri faylga (`.part`, davom ettiriladigan) — bob
          // butunlay RAM'ga olinib, keyin nusxalanib yozilmaydi.
          try {
            await remoteDataSource.downloadToFile(
              chapter.url,
              file,
              isCancelled: () => _stops.containsKey(key),
              onProgress: (received, total) {
                if (total > 0) {
                  final chapterProgress = (received / total).clamp(0.0, 1.0);
                  final overallProgress =
                      (i + chapterProgress) / pending.length;
                  final percent = (overallProgress * 100).floor();
                  if (percent == lastPercent) return;
                  lastPercent = percent;

                  downloadProgressNotifier.value =
                      Map.from(downloadProgressNotifier.value)
                        ..[downloadKey] = overallProgress
                        ..[key] = chapterProgress;

                  var accumulatedSize = 0;
                  for (final ch in downloadedChapters) {
                    accumulatedSize += ch.sizeBytes;
                  }
                  accumulatedSize += total;

                  downloadSizeNotifier.value = Map.from(
                    downloadSizeNotifier.value,
                  )..[downloadKey] = accumulatedSize;

                  if (onProgress != null) {
                    onProgress(percent, 100);
                  }
                }
              },
            );
          } on DownloadCancelledException {
            // Pauza — `.part` qoladi; bekor qilish — o'chiriladi. Qolgan
            // boblar navbat bo'yicha davom etadi.
            if (_stops.remove(key) ?? false) await _deletePart(fileName);
            continue;
          } finally {
            // To'xtatish so'rovi oxirgi bo'lakdan keyin kelgan bo'lsa — bob
            // baribir yuklandi; so'rov keyingi yuklashni to'xtatib qo'ymasin.
            _stops.remove(key);
            downloadProgressNotifier.value = Map.from(
              downloadProgressNotifier.value,
            )..remove(key);
          }

          final saved = OfflineChapter(
            order: chapter.order,
            fileName: fileName,
            wrappedKey: chapter.wrappedKey,
            iv: chapter.iv,
            mime: chapter.mime ?? '',
            sizeBytes: file.lengthSync(),
            durationSeconds: chapter.durationSeconds,
            titleValues: chapter.title?.values,
          );
          downloadedChapters.add(saved);
          _setPaused(pausedChaptersNotifier.value.difference({key}));
          await _saveChapter(
            bookId: bookId,
            format: format,
            chapter: saved,
            totalChapters: response.chapters.length,
            title: title,
            author: author,
            coverUrl: coverUrl,
            expiresAt: response.expiresAt,
            toc: response.toc,
          );
        }

        // Hammasi to'xtatildi — hech narsa yuklanmadi (xato emas).
        final result = entry(bookId, format);
        if (result == null || result.isExpired) {
          throw ApiException(message: '', code: stoppedCode);
        }
        return result;
      } finally {
        _setQueued(queuedChaptersNotifier.value.difference(pendingKeys));
        downloadProgressNotifier.value = Map.from(
          downloadProgressNotifier.value,
        )..remove(downloadKey);
        downloadSizeNotifier.value = Map.from(downloadSizeNotifier.value)
          ..remove(downloadKey);
      }
    });
  }

  /// [downloadProgressNotifier]dagi bob yuklash kaliti (0.0-1.0 qiymat).
  static String chapterProgressKey(String bookId, String format, int order) =>
      '${bookId}_${format}_ch_$order';

  /// Hozir yuklanayotgan boblar - bir xil bob ikki marta bosilsa (masalan
  /// mundarija yopilib qayta ochilganda) ikkinchi chaqiruv birinchisining
  /// natijasini kutadi, qayta yuklamaydi.
  final Map<String, Future<Either<Failure, OfflineEntry>>> _inFlightChapters =
      {};

  /// Bitta bobni alohida yuklab, OfflineEntry ro'yxatiga qo'shadi yoki yangilaydi.
  Future<Either<Failure, OfflineEntry>> downloadSingleChapter({
    required String bookId,
    required String format,
    required ChapterModel chapter,
    required String title,
    String? author,
    String? coverUrl,
    required int totalChapters,
    void Function(int received, int total)? onProgress,
  }) {
    final downloadKey = chapterProgressKey(bookId, format, chapter.order);
    final running = _inFlightChapters[downloadKey];
    if (running != null) return running;
    // "Barchasini yuklash" navbati aynan shu bobni yuklayapti.
    if (_isActive(downloadKey)) {
      return Future.value(Left(ServerFailure(message: '', code: stoppedCode)));
    }
    // Pauzadagi bob qayta bosildi (davom ettirish) yoki navbatdagi bob alohida
    // yuklanmoqda — "Barchasini yuklash" navbati uni o'tkazib yuboradi.
    _setPaused(pausedChaptersNotifier.value.difference({downloadKey}));
    _setQueued(queuedChaptersNotifier.value.difference({downloadKey}));
    _stops.remove(downloadKey);
    final future = _guard(() async {
      if (chapter.wrappedKey.isEmpty) {
        throw ApiException(
          message: 'Kontent kaliti topilmadi (bob: ${chapter.order})',
        );
      }

      // Initialize progress
      downloadProgressNotifier.value = Map.from(downloadProgressNotifier.value)
        ..[downloadKey] = 0.0;

      try {
        final dir = await _offlineDir();
        final fileName = '${bookId}_${format}_ch_${chapter.order}.enc';
        final file = File('${dir.path}/$fileName');

        // Faylga, davom ettiriladigan yuklash: tarmoq uzilsa / ilova qayta
        // ochilsa `.part` qoladi va keyingi urinish qolganidan davom etadi.
        var lastPercent = -1;
        try {
          await remoteDataSource.downloadToFile(
            chapter.url,
            file,
            isCancelled: () => _stops.containsKey(downloadKey),
            onProgress: (received, total) {
              if (total > 0) {
                final pct = (received / total).clamp(0.0, 1.0);
                // Har tarmoq bo'lagida emas — faqat butun foiz o'zgarganda.
                final percent = (pct * 100).floor();
                if (percent == lastPercent) return;
                lastPercent = percent;
                downloadProgressNotifier.value = Map.from(
                  downloadProgressNotifier.value,
                )..[downloadKey] = pct;
                downloadSizeNotifier.value = Map.from(
                  downloadSizeNotifier.value,
                )..[downloadKey] = total;

                if (onProgress != null) {
                  onProgress(received, total);
                }
              }
            },
          );
        } on DownloadCancelledException {
          // Pauza — `.part` qoladi; bekor qilish — o'chiriladi.
          if (_stops.remove(downloadKey) ?? false) await _deletePart(fileName);
          throw ApiException(message: '', code: stoppedCode);
        }
        _stops.remove(downloadKey);
        final fileSize = file.lengthSync();

        return await _saveChapter(
          bookId: bookId,
          format: format,
          chapter: OfflineChapter(
            order: chapter.order,
            fileName: fileName,
            wrappedKey: chapter.wrappedKey,
            iv: chapter.iv,
            mime: chapter.mime ?? '',
            sizeBytes: fileSize,
            durationSeconds: chapter.durationSeconds,
            titleValues: chapter.title?.values,
          ),
          totalChapters: totalChapters,
          title: title,
          author: author,
          coverUrl: coverUrl,
        );
      } finally {
        downloadProgressNotifier.value = Map.from(
          downloadProgressNotifier.value,
        )..remove(downloadKey);
        downloadSizeNotifier.value = Map.from(downloadSizeNotifier.value)
          ..remove(downloadKey);
      }
    });
    _inFlightChapters[downloadKey] = future;
    future.whenComplete(() => _inFlightChapters.remove(downloadKey));
    return future;
  }

  // ── Offline ochish (deshifrlash xotirada) ──────────────────────────────────

  Future<Either<Failure, DecryptedContent>> open(
    String bookId,
    String format, {
    int chapterIndex = 0,
  }) {
    return _guard(() async {
      final e = entry(bookId, format);
      if (e == null) throw ApiException(message: 'Kitob yuklab olinmagan');
      if (e.isExpired) {
        throw ApiException(message: 'Yuklab olingan kitob muddati tugagan');
      }

      final sw = Stopwatch()..start();
      final t = await _resolveTarget(e, chapterIndex);
      final mime = t.mime.isEmpty ? null : t.mime;
      // E-kitob sessiya ichida qayta ochilsa — RAM keshidan (fayl yo'li + hajm +
      // o'zgargan vaqt + IV aniq shu faylni bildiradi; diskka hech narsa
      // yozilmaydi).
      String? cacheKey;
      if (format == ContentFormat.ebook) {
        try {
          final st = await t.file.stat();
          if (st.type != FileSystemEntityType.notFound) {
            cacheKey =
                'offline|${t.file.path}|${st.size}|'
                '${st.modified.microsecondsSinceEpoch}|${t.iv}';
          }
        } catch (_) {}
      }
      final cached = cacheKey == null
          ? null
          : DecryptedContentCache.instance.get(cacheKey);
      if (cached != null) {
        PerfTrace.log('content($format offline): bytes from RAM cache');
        return DecryptedContent.fromBytes(cached, mime, toc: e.toc);
      }
      final dek = await cryptoService.unwrapKey(t.wrappedKey);
      final keyMs = sw.elapsedMilliseconds;
      // Faylni isolate ichida o'qiymiz — asosiy isolate'da va isolate'ga
      // jo'natishda shifrlangan bufer qo'shimcha nusxalanmaydi.
      final bytes = await compute(_decryptOffline, (t.file.path, dek, t.iv));
      if (cacheKey != null) DecryptedContentCache.instance.put(cacheKey, bytes);
      PerfTrace.log(
        'content($format offline): key ${keyMs}ms, '
        'read+decrypt ${sw.elapsedMilliseconds - keyMs}ms '
        '(${bytes.length ~/ 1024}KB)',
      );
      return DecryptedContent.fromBytes(bytes, mime, toc: e.toc);
    });
  }

  /// Yuklab olingan AUDIO bobini to'liq ochmasdan o'ynatish uchun: lokal
  /// (shifrlangan) fayl + ochilgan DEK + IV. Player faylni bo'lak-bo'lak o'qib,
  /// AES-CTR'da uchib-uchib ochadi (`EncryptedFileAudioSource`).
  ///
  /// [open] butun faylni xotiraga o'qib, to'liq deshifrlaydi — 100 MB'li bobda
  /// bu bir necha soniya olardi va bob almashish "osilib" qolardi.
  ///
  /// [chapterOrder] — bobning backend `order` raqami (1 dan boshlanadi). Bob
  /// KONTENT ro'yxatidagi indeks bilan EMAS, aynan shu raqam bilan topiladi:
  /// yuklab olinganlar ro'yxatida faqat yuklanganlar (masalan 1,2,3 yoki 3,1)
  /// turadi va ularning pozitsiyasi kontent indeksiga mos kelmaydi. Ilgari
  /// indeks bilan qidirilib, 4-bobda "Bob topilmadi" chiqar va boshqa bob
  /// o'ynab ketishi mumkin edi.
  Future<Either<Failure, OfflineAudioFile>> openAudioFile(
    String bookId, {
    required int chapterOrder,
  }) {
    return _guard(() async {
      final e = entry(bookId, ContentFormat.audio);
      if (e == null) throw ApiException(message: 'Kitob yuklab olinmagan');
      if (e.isExpired) {
        throw ApiException(message: 'Yuklab olingan kitob muddati tugagan');
      }
      final t = await _resolveTarget(e, 0, chapterOrder: chapterOrder);
      final dek = await cryptoService.unwrapKey(t.wrappedKey);
      return OfflineAudioFile(
        file: t.file,
        key: dek,
        iv: t.iv,
        mime: t.mime.isEmpty ? null : t.mime,
      );
    });
  }

  /// So'ralgan bobning lokal fayli va kalit ma'lumotlari.
  /// [chapterOrder] berilsa bob `order` bo'yicha topiladi (audio); bo'lmasa
  /// [chapterIndex] — yuklab olinganlar ro'yxatidagi pozitsiya (e-kitob: 0).
  Future<({File file, String wrappedKey, String iv, String mime})>
  _resolveTarget(OfflineEntry e, int chapterIndex, {int? chapterOrder}) async {
    final String targetFileName;
    final String targetWrappedKey;
    final String targetIv;
    final String targetMime;

    if (e.chapters.isNotEmpty) {
      final OfflineChapter ch;
      if (chapterOrder != null) {
        final i = e.chapters.indexWhere((c) => c.order == chapterOrder);
        if (i < 0) {
          throw ApiException(message: 'Bob yuklab olinmagan ($chapterOrder)');
        }
        ch = e.chapters[i];
      } else {
        if (chapterIndex < 0 || chapterIndex >= e.chapters.length) {
          throw ApiException(message: 'Bob topilmadi');
        }
        ch = e.chapters[chapterIndex];
      }
      targetFileName = ch.fileName;
      targetWrappedKey = ch.wrappedKey;
      targetIv = ch.iv;
      targetMime = ch.mime;
    } else {
      // Legacy fallback
      if (chapterIndex != 0) {
        throw ApiException(message: 'Eski yuklanishda faqat 1-bob mavjud');
      }
      targetFileName = e.fileName;
      targetWrappedKey = e.wrappedKey;
      targetIv = e.iv;
      targetMime = e.mime;
    }

    final dir = await _offlineDir();
    final file = File('${dir.path}/$targetFileName');
    if (!file.existsSync()) {
      throw ApiException(message: 'Lokal fayl topilmadi');
    }
    return (
      file: file,
      wrappedKey: targetWrappedKey,
      iv: targetIv,
      mime: targetMime,
    );
  }

  // ── Davolash (online qayta yuklab, eskirgan kalitni yangilash) ─────────────

  /// Buzilgan/eskirgan offline yozuvni online qayta yuklab "davolaydi".
  Future<Either<Failure, DecryptedContent>> repair(
    String bookId,
    String format, {
    int chapterIndex = 0,
  }) {
    return _guard(() async {
      final old = entry(bookId, format);
      final deviceId = authHiveService.getDeviceId();

      final response = await remoteDataSource.getFullContent(
        bookId,
        deviceId: deviceId,
        format: format,
      );
      if (response.isEmpty) {
        throw ApiException(message: 'Kontent topilmadi (chapters bo\'sh)');
      }

      // Delete existing local files before repair to avoid duplicates
      if (old != null) {
        if (old.chapters.isNotEmpty) {
          for (final ch in old.chapters) {
            await _deleteFile(ch.fileName);
          }
        } else {
          await _deleteFile(old.fileName);
        }
      }

      final List<OfflineChapter> downloadedChapters = [];
      final List<File> filesToClean = [];

      try {
        for (var i = 0; i < response.chapters.length; i++) {
          final chapter = response.chapters[i];
          if (chapter.wrappedKey.isEmpty) {
            throw ApiException(
              message: 'Kontent kaliti topilmadi (bob: ${chapter.order})',
            );
          }

          final dir = await _offlineDir();
          final fileName = '${bookId}_${format}_ch_${chapter.order}.enc';
          final file = File('${dir.path}/$fileName');
          filesToClean.add(file);
          // Bevosita faylga (RAM'ga to'liq olinmaydi, davom ettiriladi).
          await remoteDataSource.downloadToFile(chapter.url, file);

          downloadedChapters.add(
            OfflineChapter(
              order: chapter.order,
              fileName: fileName,
              wrappedKey: chapter.wrappedKey,
              iv: chapter.iv,
              mime: chapter.mime ?? '',
              sizeBytes: await file.length(),
              durationSeconds: chapter.durationSeconds,
              titleValues: chapter.title?.values,
            ),
          );
        }

        final e = OfflineEntry(
          bookId: bookId,
          format: format,
          fileName: downloadedChapters.first.fileName,
          wrappedKey: downloadedChapters.first.wrappedKey,
          iv: downloadedChapters.first.iv,
          mime: downloadedChapters.first.mime,
          expiresAt: response.expiresAt,
          title: old?.title ?? '',
          author: old?.author,
          coverUrl: old?.coverUrl,
          sizeBytes: downloadedChapters.fold(
            0,
            (sum, ch) => sum + ch.sizeBytes,
          ),
          downloadedAt: DateTime.now(),
          chapters: downloadedChapters,
          toc: response.toc,
          isFullyDownloaded: true,
        );
        await _b.put(e.key, e.toMap());

        // Decrypt the requested chapter index
        final targetChapter = downloadedChapters[chapterIndex];
        final file = File(
          '${(await _offlineDir()).path}/${targetChapter.fileName}',
        );
        final dek = await cryptoService.unwrapKey(targetChapter.wrappedKey);
        final bytes = await compute(_decryptOffline, (
          file.path,
          dek,
          targetChapter.iv,
        ));
        return DecryptedContent.fromBytes(
          bytes,
          targetChapter.mime.isEmpty ? null : targetChapter.mime,
          toc: response.toc,
        );
      } catch (e) {
        // Clean up
        for (final file in filesToClean) {
          if (file.existsSync()) {
            try {
              await file.delete();
            } catch (_) {}
          }
        }
        rethrow;
      }
    });
  }

  // ── O'chirish ──────────────────────────────────────────────────────────────

  Future<void> remove(String bookId, String format) async {
    // Pauzadagi (yozuvga kirmagan) boblarning `.part` lari ham — aks holda
    // keyingi yuklash ulardan davom etib, eski fayl bilan aralashardi.
    try {
      final dir = await _offlineDir();
      final prefix = '${bookId}_${format}_ch_';
      for (final f in dir.listSync().whereType<File>()) {
        final name = f.uri.pathSegments.last;
        if (name.startsWith(prefix) &&
            (name.endsWith('.part') || name.endsWith('.part.meta'))) {
          f.deleteSync();
        }
      }
    } catch (_) {}
    final chPrefix = '${bookId}_${format}_ch_';
    _setPaused({
      for (final k in pausedChaptersNotifier.value)
        if (!k.startsWith(chPrefix)) k,
    });
    final e = entry(bookId, format);
    if (e != null) {
      if (e.chapters.isNotEmpty) {
        for (final ch in e.chapters) {
          await _deleteFile(ch.fileName);
        }
      } else {
        await _deleteFile(e.fileName);
      }
      await _b.delete(e.key);
    }
  }

  Future<void> removeBook(String bookId) async {
    for (final f in [ContentFormat.ebook, ContentFormat.audio]) {
      await remove(bookId, f);
    }
  }

  Future<void> clearAllDownloads() async {
    await _b.clear();
    try {
      final dir = await _offlineDir();
      if (dir.existsSync()) {
        await dir.delete(recursive: true);
      }
    } catch (_) {}
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  Future<Directory> _offlineDir() async {
    final base = await getApplicationSupportDirectory();
    final dir = Directory('${base.path}/offline_content');
    if (!dir.existsSync()) dir.createSync(recursive: true);
    return dir;
  }

  Future<void> _deleteFile(String fileName) async {
    try {
      final dir = await _offlineDir();
      final file = File('${dir.path}/$fileName');
      if (file.existsSync()) await file.delete();
    } catch (_) {
      /* jim */
    }
  }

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
    } catch (e, st) {
      debugPrint('[OfflineDownloadService] xatolik: $e\n$st');
      return Left(ServerFailure(message: 'Kutilmagan xatolik: $e'));
    }
  }
}

// Isolate entry — AES-256-CTR deshifrlash (katta fayllarda UI bloklanmaydi).
Uint8List _decryptOffline((String, Uint8List, String) args) {
  return DeviceCryptoService.aesCtrDecrypt(
    data: File(args.$1).readAsBytesSync(),
    key: args.$2,
    ivHex: args.$3,
  );
}
