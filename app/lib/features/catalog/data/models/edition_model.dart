import 'package:equatable/equatable.dart';

/// A format edition of a book (MOBILE_FLUTTER doc §5).
/// `format` is `AUDIO` or `EBOOK`.
class EditionModel extends Equatable {
  final String id;
  final String format;
  final String? narrator;
  final int? durationSeconds;
  final int? pageCount;

  /// `AVAILABLE | COMING_SOON`. Server COMING_SOON nashrni `editions[]` ga
  /// qo'shmaydi — uning o'rniga BookDto `comingSoonFormats[]` keladi va
  /// [CatalogBookModel.fromJson] shu formatlar uchun "Tez orada" nashrini
  /// o'zi yasaydi (kitob sahifasidagi tanlagich o'zgarishsiz ishlaydi).
  final String? status;

  /// Boblar soni (`GET /books/:id` — AUDIO'da keladi). `0` — boblar hali
  /// yuklanmagan: `GET /books/:id/chapters` so'ralmaydi. `null` — noma'lum.
  final int? chapterCount;

  /// EBOOK: admin kiritgan o'qish vaqti (daqiqa). `null` — ilova
  /// `pageCount` dan hisoblaydi.
  final int? estimatedReadingMinutes;

  /// Bepul namuna bormi (`editions[].hasPreview`). `null` — server bu
  /// maydonni yubormaydi (eski backend): ilova namunani so'rov bilan tekshiradi.
  final bool? hasPreview;

  const EditionModel({
    required this.id,
    required this.format,
    this.narrator,
    this.durationSeconds,
    this.pageCount,
    this.status,
    this.chapterCount,
    this.estimatedReadingMinutes,
    this.hasPreview,
  });

  bool get isAudio => format == 'AUDIO';
  bool get isEbook => format == 'EBOOK';
  bool get isComingSoon => status?.toUpperCase() == 'COMING_SOON';

  factory EditionModel.fromJson(Map<String, dynamic> json) {
    return EditionModel(
      id: json['id'] as String? ?? '',
      format: json['format'] as String? ?? '',
      narrator: json['narrator'] as String?,
      durationSeconds: (json['durationSeconds'] as num?)?.toInt(),
      pageCount: (json['pageCount'] as num?)?.toInt(),
      status: json['status'] as String?,
      chapterCount: (json['chapterCount'] as num?)?.toInt(),
      estimatedReadingMinutes: (json['estimatedReadingMinutes'] as num?)
          ?.toInt(),
      hasPreview: json['hasPreview'] as bool?,
    );
  }

  @override
  List<Object?> get props => [
    id,
    format,
    narrator,
    durationSeconds,
    pageCount,
    status,
    chapterCount,
    estimatedReadingMinutes,
    hasPreview,
  ];
}
