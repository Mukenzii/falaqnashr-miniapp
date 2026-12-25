import 'package:equatable/equatable.dart';
import '../../../../core/network/paginated.dart';
import '../../../catalog/data/models/book_model.dart';

/// Library tabs: `GET /library?tab=ALL|SAVED|PURCHASED|DOWNLOADED|NOW_READING|AUDIO|FINISHED`
/// (BACKEND_API §3.20). [downloaded] — ilovada lokal (OfflineDownloadService),
/// server tabi so'ralmaydi. Yangi qiymatlar OXIRIGA qo'shiladi — tab indeksi
/// (`?tab=<index>` deep-link, sozlamalar) o'zgarmasin.
enum LibraryTab { all, saved, purchased, downloaded, nowReading, audio, finished }

extension LibraryTabApi on LibraryTab {
  String get apiValue => switch (this) {
    LibraryTab.all => 'ALL',
    LibraryTab.saved => 'SAVED',
    LibraryTab.purchased => 'PURCHASED',
    LibraryTab.downloaded => 'DOWNLOADED',
    LibraryTab.nowReading => 'NOW_READING',
    LibraryTab.audio => 'AUDIO',
    LibraryTab.finished => 'FINISHED',
  };
}

int? _int(dynamic v) => v is num ? v.toInt() : int.tryParse('${v ?? ''}');

double? _double(dynamic v) =>
    v is num ? v.toDouble() : double.tryParse('${v ?? ''}');

DateTime? _date(dynamic v) => v is String ? DateTime.tryParse(v) : null;

/// Reading/listening progress of one format (`GET/PUT /books/:id/progress`
/// elementi, `/library/continue` dagi `ebookProgress`/`audioProgress`).
///
/// - AUDIO: [chapterIndex] — backend bob `order`i (0 dan), [position] — shu
///   bob ichidagi soniya; [percent] — butun kitob foizi.
/// - EBOOK: [position] — qurilma sahifasi (faqat ko'rsatish), [percent] —
///   butun kitob foizi (o'nlik), [chapterIndex] — `toc[]` indeksi.
///
/// `remaining*`, [printPageTotal], [chapterDurationSeconds],
/// [completedChapters] — faqat `/library/continue` javobida (server hisoblaydi).
class ProgressModel extends Equatable {
  final String bookId;
  final String format; // AUDIO | EBOOK
  final int position;
  final double percent; // 0–100
  final int? chapterIndex;
  final int? printPage;
  final DateTime? finishedAt;
  final DateTime? updatedAt;
  final int? remainingSeconds;
  final int? remainingMinutes;
  final int? printPageTotal;
  final int? chapterDurationSeconds;
  final List<int> completedChapters;

  const ProgressModel({
    required this.bookId,
    required this.format,
    this.position = 0,
    this.percent = 0,
    this.chapterIndex,
    this.printPage,
    this.finishedAt,
    this.updatedAt,
    this.remainingSeconds,
    this.remainingMinutes,
    this.printPageTotal,
    this.chapterDurationSeconds,
    this.completedChapters = const [],
  });

  bool get isAudio => format == 'AUDIO';

  factory ProgressModel.fromJson(Map<String, dynamic> json) {
    final completed = json['completedChapters'];
    return ProgressModel(
      bookId: json['bookId'] as String? ?? '',
      format: json['format'] as String? ?? '',
      position: _int(json['position']) ?? 0,
      percent: _double(json['percent']) ?? 0,
      chapterIndex: _int(json['chapterIndex']),
      printPage: _int(json['printPage']),
      finishedAt: _date(json['finishedAt']),
      updatedAt: _date(json['updatedAt']),
      remainingSeconds: _int(json['remainingSeconds']),
      remainingMinutes: _int(json['remainingMinutes']),
      printPageTotal: _int(json['printPageTotal']),
      chapterDurationSeconds: _int(json['chapterDurationSeconds']),
      completedChapters: completed is List
          ? completed.map(_int).whereType<int>().toList()
          : const [],
    );
  }

  @override
  List<Object?> get props => [
    bookId,
    format,
    position,
    percent,
    chapterIndex,
    printPage,
    finishedAt,
    updatedAt,
    remainingSeconds,
    remainingMinutes,
    printPageTotal,
    chapterDurationSeconds,
    completedChapters,
  ];
}

/// Xatcho'p joylashuvi (EBOOK) — iqtiboslardagi `locator` bilan bir xil
/// nomlar (BACKEND_API §3.27): blok + blok ichidagi siljish. Shrift/o'lcham
/// o'zgarsa ham aniq sahifani topish uchun.
class BookmarkLocator extends Equatable {
  final int blockStart;
  final int offStart;

  const BookmarkLocator({required this.blockStart, this.offStart = 0});

  static BookmarkLocator? tryParse(dynamic json) {
    if (json is! Map) return null;
    final block = _int(json['blockStart']);
    if (block == null) return null;
    return BookmarkLocator(
      blockStart: block,
      offStart: _int(json['offStart']) ?? 0,
    );
  }

  Map<String, dynamic> toJson() => {
    'blockStart': blockStart,
    'offStart': offStart,
  };

  @override
  List<Object?> get props => [blockStart, offStart];
}

/// A reading/listening bookmark: `{ id, bookId, format, position, note?,
/// chapterIndex?, percent?, locator?, createdAt }` (BACKEND_API §3.27).
/// AUDIO: [position] — bob ichidagi soniya, [chapterIndex] — bob `order`i.
/// EBOOK: [position] — qurilma sahifasi (eski yozuvlar), [percent] va
/// [locator] — qurilmadan mustaqil joy.
class BookmarkModel extends Equatable {
  final String id;
  final String bookId;
  final String format; // AUDIO | EBOOK
  final int position;
  final String? note;
  final int? chapterIndex;
  final double? percent;
  final BookmarkLocator? locator;
  final DateTime? createdAt;

  const BookmarkModel({
    required this.id,
    this.bookId = '',
    required this.format,
    this.position = 0,
    this.note,
    this.chapterIndex,
    this.percent,
    this.locator,
    this.createdAt,
  });

  factory BookmarkModel.fromJson(Map<String, dynamic> json) {
    return BookmarkModel(
      id: json['id'] as String? ?? '',
      bookId: json['bookId'] as String? ?? '',
      format: json['format'] as String? ?? '',
      position: _int(json['position']) ?? 0,
      note: json['note'] is String ? json['note'] as String : null,
      chapterIndex: _int(json['chapterIndex']),
      percent: _double(json['percent']),
      locator: BookmarkLocator.tryParse(json['locator']),
      createdAt: _date(json['createdAt']),
    );
  }

  /// Reader joriy sahifalash bo'yicha hisoblangan sahifa bilan nusxa
  /// ([position] — faqat ko'rsatish/sakrash uchun; serverga yuborilmaydi).
  BookmarkModel withPosition(int value) => value == position
      ? this
      : BookmarkModel(
          id: id,
          bookId: bookId,
          format: format,
          position: value,
          note: note,
          chapterIndex: chapterIndex,
          percent: percent,
          locator: locator,
          createdAt: createdAt,
        );

  @override
  List<Object?> get props => [
    id,
    bookId,
    format,
    position,
    note,
    chapterIndex,
    percent,
    locator,
    createdAt,
  ];
}

/// `GET /library/continue[?format=]` payload (BACKEND_API §3.18): oxirgi
/// ochilgan kitob, oxirgi format progressi va ikkala format progressi.
class ContinueReadingModel extends Equatable {
  final CatalogBookModel book;

  /// Oxirgi format progressi (eski maydon).
  final ProgressModel? progress;

  /// `AUDIO` | `EBOOK` — oxirgi ochilgan format (yo'q bo'lsa [progress] dan).
  final String? lastFormat;
  final DateTime? lastOpenedAt;
  final ProgressModel? ebookProgress;
  final ProgressModel? audioProgress;

  const ContinueReadingModel({
    required this.book,
    this.progress,
    this.lastFormat,
    this.lastOpenedAt,
    this.ebookProgress,
    this.audioProgress,
  });

  factory ContinueReadingModel.fromJson(Map<String, dynamic> json) {
    ProgressModel? p(String key) {
      final raw = json[key];
      return raw is Map<String, dynamic> ? ProgressModel.fromJson(raw) : null;
    }

    final progress = p('progress');
    final last = json['lastFormat'];
    return ContinueReadingModel(
      book: CatalogBookModel.fromJson(
        json['book'] as Map<String, dynamic>? ?? const {},
      ),
      progress: progress,
      lastFormat: last is String && last.isNotEmpty ? last : progress?.format,
      lastOpenedAt: _date(json['lastOpenedAt']) ?? progress?.updatedAt,
      ebookProgress: p('ebookProgress'),
      audioProgress: p('audioProgress'),
    );
  }

  /// Oxirgi format audio-mi (format umuman noma'lum bo'lsa — kitobda faqat
  /// audio bo'lgandagina).
  bool get lastIsAudio =>
      lastFormat == 'AUDIO' ||
      (lastFormat == null && book.hasAudio && !book.hasEbook);

  /// Shu format progressi (yangi maydonlar bo'lmasa — eski [progress]).
  ProgressModel? progressFor(String format) {
    final p = format == 'AUDIO' ? audioProgress : ebookProgress;
    if (p != null) return p;
    return progress?.format == format ? progress : null;
  }

  /// Oxirgi format progressi.
  ProgressModel? get lastProgress =>
      progressFor(lastIsAudio ? 'AUDIO' : 'EBOOK') ?? progress;

  @override
  List<Object?> get props => [
    book,
    progress,
    lastFormat,
    lastOpenedAt,
    ebookProgress,
    audioProgress,
  ];
}

/// Kutubxona elementidagi `myProgress` (BACKEND_API §3.20).
class LibraryMyProgress extends Equatable {
  final double percent; // 0–100, `lastFormat` progressi
  final String status; // NOT_STARTED | IN_PROGRESS | FINISHED
  final String? lastFormat;
  final String? chapterTitle;
  final int? remainingMinutes;
  final DateTime? lastOpenedAt;

  const LibraryMyProgress({
    this.percent = 0,
    this.status = 'NOT_STARTED',
    this.lastFormat,
    this.chapterTitle,
    this.remainingMinutes,
    this.lastOpenedAt,
  });

  bool get isFinished => status == 'FINISHED';
  bool get isStarted => status != 'NOT_STARTED';

  static LibraryMyProgress? tryParse(dynamic json) {
    if (json is! Map) return null;
    final status = json['status'];
    final title = json['chapterTitle'];
    return LibraryMyProgress(
      percent: _double(json['percent']) ?? 0,
      status: status is String && status.isNotEmpty ? status : 'NOT_STARTED',
      lastFormat: json['lastFormat'] as String?,
      chapterTitle: title is String && title.isNotEmpty ? title : null,
      remainingMinutes: _int(json['remainingMinutes']),
      lastOpenedAt: _date(json['lastOpenedAt']),
    );
  }

  @override
  List<Object?> get props => [
    percent,
    status,
    lastFormat,
    chapterTitle,
    remainingMinutes,
    lastOpenedAt,
  ];
}

/// `GET /library` sahifasi: kitoblar + har kitobning `myProgress`i
/// (CatalogBookModel bu maydonni o'qimaydi — alohida xarita).
class LibraryPageModel {
  const LibraryPageModel({required this.page, this.progress = const {}});

  final Paginated<CatalogBookModel> page;

  /// bookId → myProgress.
  final Map<String, LibraryMyProgress> progress;

  factory LibraryPageModel.fromJson(Map<String, dynamic> json) {
    final raw = json['items'];
    return LibraryPageModel(
      page: Paginated<CatalogBookModel>.fromJson(
        json,
        CatalogBookModel.fromJson,
      ),
      progress: raw is List ? progressOf(raw) : const {},
    );
  }

  static Map<String, LibraryMyProgress> progressOf(List<dynamic> rawItems) {
    final out = <String, LibraryMyProgress>{};
    for (final raw in rawItems) {
      if (raw is! Map) continue;
      final id = raw['id'];
      final p = LibraryMyProgress.tryParse(raw['myProgress']);
      if (id is String && p != null) out[id] = p;
    }
    return out;
  }
}

/// `GET /library/counts` — `{ ALL, NOW_READING, AUDIO, SAVED, PURCHASED,
/// FINISHED }` (DOWNLOADED — lokal, ilova o'zi sanaydi).
class LibraryCounts extends Equatable {
  const LibraryCounts(this.byTab);

  final Map<LibraryTab, int> byTab;

  int? operator [](LibraryTab tab) => byTab[tab];

  factory LibraryCounts.fromJson(Map<String, dynamic> json) {
    final out = <LibraryTab, int>{};
    for (final tab in LibraryTab.values) {
      if (tab == LibraryTab.downloaded) continue;
      final v = _int(json[tab.apiValue]);
      if (v != null) out[tab] = v;
    }
    return LibraryCounts(out);
  }

  @override
  List<Object?> get props => [byTab];
}
