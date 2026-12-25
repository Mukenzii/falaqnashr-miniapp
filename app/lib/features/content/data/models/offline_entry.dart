import 'content_keys_model.dart';

class OfflineChapter {
  final int order;
  final String fileName;
  final String wrappedKey;
  final String iv;
  final String mime;
  final int sizeBytes;
  final int? durationSeconds;
  final Map<String, String>? titleValues;

  const OfflineChapter({
    required this.order,
    required this.fileName,
    required this.wrappedKey,
    required this.iv,
    required this.mime,
    required this.sizeBytes,
    this.durationSeconds,
    this.titleValues,
  });

  Map<String, dynamic> toMap() => {
    'order': order,
    'fileName': fileName,
    'wrappedKey': wrappedKey,
    'iv': iv,
    'mime': mime,
    'sizeBytes': sizeBytes,
    'durationSeconds': durationSeconds,
    'titleValues': titleValues,
  };

  factory OfflineChapter.fromMap(Map<String, dynamic> m) => OfflineChapter(
    order: (m['order'] as num?)?.toInt() ?? 0,
    fileName: m['fileName'] as String? ?? '',
    wrappedKey: m['wrappedKey'] as String? ?? '',
    iv: m['iv'] as String? ?? '',
    mime: m['mime'] as String? ?? '',
    sizeBytes: (m['sizeBytes'] as num?)?.toInt() ?? 0,
    durationSeconds: (m['durationSeconds'] as num?)?.toInt(),
    titleValues: m['titleValues'] != null
        ? Map<String, String>.from(m['titleValues'] as Map)
        : null,
  );
}

/// Lokal saqlangan (offline) kontent yozuvi — Hive'da metadata sifatida turadi.
/// Shifrlangan fayl diskda (.enc), bu yerda uni ochish uchun kalitlar va
/// ko'rsatish uchun kitob ma'lumotlari saqlanami.
class OfflineEntry {
  final String bookId;
  final String format; // EBOOK | AUDIO
  final String
  fileName; // offline papkadagi fayl nomi (.enc) — legacy / fallback
  final String wrappedKey; // RSA-OAEP o'ralgan DEK (base64) — legacy / fallback
  final String iv; // hex — legacy / fallback
  final String mime; // legacy / fallback
  final DateTime? expiresAt; // litsenziya muddati (≈30 kun)
  final String title;
  final String? author;
  final String? coverUrl;
  final int sizeBytes;
  final DateTime downloadedAt;

  // Yangi maydonlar
  final List<OfflineChapter> chapters;
  final List<TocEntryModel> toc;
  final bool isFullyDownloaded;

  const OfflineEntry({
    required this.bookId,
    required this.format,
    required this.fileName,
    required this.wrappedKey,
    required this.iv,
    required this.mime,
    required this.title,
    this.author,
    this.coverUrl,
    this.expiresAt,
    this.sizeBytes = 0,
    required this.downloadedAt,
    this.chapters = const [],
    this.toc = const [],
    this.isFullyDownloaded = false,
  });

  String get key => '$bookId|$format';

  bool get isExpired => expiresAt != null && DateTime.now().isAfter(expiresAt!);

  static String makeKey(String bookId, String format) => '$bookId|$format';

  Map<String, dynamic> toMap() => {
    'bookId': bookId,
    'format': format,
    'fileName': fileName,
    'wrappedKey': wrappedKey,
    'iv': iv,
    'mime': mime,
    'expiresAt': expiresAt?.toIso8601String(),
    'title': title,
    'author': author,
    'coverUrl': coverUrl,
    'sizeBytes': sizeBytes,
    'downloadedAt': downloadedAt.toIso8601String(),
    'chapters': chapters.map((c) => c.toMap()).toList(),
    'toc': toc
        .map(
          (t) => {
            'title': t.title?.toJson(),
            'anchor': t.anchor,
            'percent': t.percent,
          },
        )
        .toList(),
    'isFullyDownloaded': isFullyDownloaded,
  };

  factory OfflineEntry.fromMap(Map<String, dynamic> m) {
    final rawChapters = m['chapters'];
    final List<OfflineChapter> chapters;
    if (rawChapters is List) {
      chapters = rawChapters
          .whereType<Map>()
          .map((c) => OfflineChapter.fromMap(Map<String, dynamic>.from(c)))
          .toList();
    } else {
      chapters = const [];
    }

    final rawToc = m['toc'];
    final List<TocEntryModel> toc;
    if (rawToc is List) {
      toc = rawToc
          .whereType<Map>()
          .map((t) => TocEntryModel.fromJson(Map<String, dynamic>.from(t)))
          .toList();
    } else {
      toc = const [];
    }

    return OfflineEntry(
      bookId: m['bookId'] as String? ?? '',
      format: m['format'] as String? ?? '',
      fileName: m['fileName'] as String? ?? '',
      wrappedKey: m['wrappedKey'] as String? ?? '',
      iv: m['iv'] as String? ?? '',
      mime: m['mime'] as String? ?? '',
      expiresAt: m['expiresAt'] == null
          ? null
          : DateTime.tryParse(m['expiresAt'] as String),
      title: m['title'] as String? ?? '',
      author: m['author'] as String?,
      coverUrl: m['coverUrl'] as String?,
      sizeBytes: (m['sizeBytes'] as num?)?.toInt() ?? 0,
      downloadedAt: m['downloadedAt'] == null
          ? DateTime.fromMillisecondsSinceEpoch(0)
          : (DateTime.tryParse(m['downloadedAt'] as String) ??
                DateTime.fromMillisecondsSinceEpoch(0)),
      chapters: chapters,
      toc: toc,
      isFullyDownloaded: m['isFullyDownloaded'] as bool? ?? (chapters.isEmpty),
    );
  }
}
