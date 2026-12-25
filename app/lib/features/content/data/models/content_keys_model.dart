import 'package:equatable/equatable.dart';
import '../../../../core/utils/localized_text.dart';

/// Yangi API shartnomasi (MOBILE_FLUTTER doc §8):
/// `POST /books/:id/content` endi `{ chapters: [...] }` qaytaradi.
///
/// E-kitob / bir faylли audio = 1 element (`chapters[0]`).
/// Bob bo'lib yuklangan audiokitob = ko'p element (`order` tartibida).
class ChapterModel extends Equatable {
  final int order;
  final LocalizedText? title; // bob nomi (audiokitob treklar uchun)
  final String url; // R2/CDN signed URL
  final String wrappedKey; // RSA-OAEP o'ralgan DEK (base64)
  final String iv; // hex
  final String? mime; // audio/* | application/epub+zip | application/pdf
  final int? durationSeconds; // faqat audio boblarda

  const ChapterModel({
    required this.order,
    this.title,
    required this.url,
    required this.wrappedKey,
    required this.iv,
    this.mime,
    this.durationSeconds,
  });

  factory ChapterModel.fromJson(Map<String, dynamic> json) => ChapterModel(
    order: (json['order'] as num?)?.toInt() ?? 0,
    title: json['title'] == null ? null : LocalizedText.fromJson(json['title']),
    url: json['url'] as String? ?? '',
    wrappedKey: json['wrappedKey'] as String? ?? '',
    iv: json['iv'] as String? ?? '',
    mime: json['mime'] as String?,
    durationSeconds: (json['durationSeconds'] as num?)?.toInt(),
  );

  @override
  List<Object?> get props => [
    order,
    title,
    url,
    wrappedKey,
    iv,
    mime,
    durationSeconds,
  ];
}

/// E-kitob mundarijasi elementi (delivery javobidagi `toc[]`).
/// Bobga sakrash: `anchor` (toza-matn parchasi) yoki zaxira `percent` (0–100).
class TocEntryModel extends Equatable {
  final LocalizedText? title;
  final String? anchor; // bob boshidagi toza-matn parchasi (aniq sakrash)
  final double percent; // 0–100 (zaxira sakrash)

  const TocEntryModel({this.title, this.anchor, this.percent = 0});

  factory TocEntryModel.fromJson(Map<String, dynamic> json) => TocEntryModel(
    title: json['title'] == null ? null : LocalizedText.fromJson(json['title']),
    anchor: json['anchor'] as String?,
    percent: (json['percent'] as num?)?.toDouble() ?? 0,
  );

  @override
  List<Object?> get props => [title, anchor, percent];
}

/// To'liq kontent javob modeli — backend `{ chapters: [...], toc: [...], algo, ... }`.
class ContentResponseModel extends Equatable {
  final List<ChapterModel> chapters;
  final List<TocEntryModel> toc; // e-kitob mundarijasi (audio'da bo'sh)
  final String algo;
  final DateTime? expiresAt;
  final int? urlExpiresIn;

  const ContentResponseModel({
    required this.chapters,
    this.toc = const [],
    this.algo = 'aes-256-ctr',
    this.expiresAt,
    this.urlExpiresIn,
  });

  bool get isEmpty => chapters.isEmpty;

  /// E-kitob / bir faylли audio uchun birinchi (yagona) bob.
  ChapterModel? get first => chapters.isEmpty ? null : chapters.first;

  factory ContentResponseModel.fromJson(Map<String, dynamic> json) {
    final rawChapters = json['chapters'];
    final List<ChapterModel> chapters;
    if (rawChapters is List) {
      chapters =
          rawChapters
              .whereType<Map<String, dynamic>>()
              .map(ChapterModel.fromJson)
              .toList()
            ..sort((a, b) => a.order.compareTo(b.order));
    } else {
      chapters = const [];
    }
    final rawToc = json['toc'];
    final List<TocEntryModel> toc = rawToc is List
        ? rawToc
              .whereType<Map<String, dynamic>>()
              .map(TocEntryModel.fromJson)
              .toList()
        : const [];
    return ContentResponseModel(
      chapters: chapters,
      toc: toc,
      algo: json['algo'] as String? ?? 'aes-256-ctr',
      expiresAt: json['expiresAt'] == null
          ? null
          : DateTime.tryParse(json['expiresAt'] as String),
      urlExpiresIn: (json['urlExpiresIn'] as num?)?.toInt(),
    );
  }

  @override
  List<Object?> get props => [chapters, toc, algo, expiresAt, urlExpiresIn];
}

/// Preview javob modeli — `{ url, key, iv, algo, expiresIn, mime }`.
/// (Eski shartnoma o'zgarmadi — preview hali bitta fayl.)
class PreviewKeysModel extends Equatable {
  final String url;
  final String key; // base64 DEK (ochiq beriladi)
  final String iv; // hex
  final String algo;
  final String? mime;
  final int? expiresIn;

  const PreviewKeysModel({
    required this.url,
    required this.key,
    required this.iv,
    this.algo = 'aes-256-ctr',
    this.mime,
    this.expiresIn,
  });

  factory PreviewKeysModel.fromJson(Map<String, dynamic> json) =>
      PreviewKeysModel(
        url: json['url'] as String? ?? '',
        key: json['key'] as String? ?? '',
        iv: json['iv'] as String? ?? '',
        algo: json['algo'] as String? ?? 'aes-256-ctr',
        mime: json['mime'] as String?,
        expiresIn: (json['expiresIn'] as num?)?.toInt(),
      );

  @override
  List<Object?> get props => [url, key, iv, algo, mime, expiresIn];
}
