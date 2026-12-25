import 'package:equatable/equatable.dart';

import '../../../../core/utils/localized_text.dart';

/// `GET /books/:id/chapters?format=AUDIO|EBOOK` — ochiq (kirish huquqisiz
/// ham) boblar ro'yxati: `{ format, items: [...] }` (BACKEND_API §3.17).
class BookChaptersModel extends Equatable {
  final String format;
  final List<BookChapterItem> items;

  const BookChaptersModel({required this.format, this.items = const []});

  factory BookChaptersModel.fromJson(Map<String, dynamic> json) {
    final raw = json['items'];
    final items = raw is List
        ? raw.whereType<Map<String, dynamic>>().map(BookChapterItem.fromJson).toList()
        : <BookChapterItem>[];
    items.sort((a, b) => a.order.compareTo(b.order));
    return BookChaptersModel(
      format: json['format'] as String? ?? '',
      items: items,
    );
  }

  @override
  List<Object?> get props => [format, items];
}

/// AUDIO: `{ order, title, durationSeconds }`; EBOOK: mundarija qatori
/// (`title`, `percent`, ixtiyoriy `printPage`). `order` — `/content`
/// dagi `chapters[].order` bilan bir xil (0 dan).
class BookChapterItem extends Equatable {
  final int order;
  final LocalizedText? title;
  final int? durationSeconds;
  final double? percent;
  final int? printPage;

  const BookChapterItem({
    required this.order,
    this.title,
    this.durationSeconds,
    this.percent,
    this.printPage,
  });

  factory BookChapterItem.fromJson(Map<String, dynamic> json) {
    final rawTitle = json['title'];
    return BookChapterItem(
      order: (json['order'] as num?)?.toInt() ??
          (json['tocIndex'] as num?)?.toInt() ??
          0,
      title: rawTitle == null ? null : LocalizedText.fromJson(rawTitle),
      durationSeconds: (json['durationSeconds'] as num?)?.toInt(),
      percent: (json['percent'] as num?)?.toDouble(),
      printPage: (json['printPage'] as num?)?.toInt(),
    );
  }

  @override
  List<Object?> get props => [order, title, durationSeconds, percent, printPage];
}

/// `GET /books/:id/reviews/summary` (BACKEND_API §3.24):
/// `{ avgRating, ratingCount, reviewCount, distribution: {"5": 61, …} }` —
/// taqsimot **foizda**.
class ReviewSummaryModel extends Equatable {
  final double avgRating;

  /// Baholar soni (matnli ham, matnsiz ham) — "128 ta baho".
  final int ratingCount;
  final int reviewCount;

  /// Yulduz → ulush (0..1).
  final Map<int, double> distribution;

  const ReviewSummaryModel({
    this.avgRating = 0,
    this.ratingCount = 0,
    this.reviewCount = 0,
    this.distribution = const {},
  });

  factory ReviewSummaryModel.fromJson(Map<String, dynamic> json) {
    double num_(dynamic raw) {
      if (raw is num) return raw.toDouble();
      if (raw is String) return double.tryParse(raw) ?? 0;
      return 0;
    }

    final dist = <int, double>{};
    final raw = json['distribution'];
    if (raw is Map) {
      for (var s = 1; s <= 5; s++) {
        dist[s] = (num_(raw['$s']) / 100).clamp(0.0, 1.0);
      }
    }
    return ReviewSummaryModel(
      avgRating: num_(json['avgRating']),
      ratingCount: (json['ratingCount'] as num?)?.toInt() ?? 0,
      reviewCount: (json['reviewCount'] as num?)?.toInt() ?? 0,
      distribution: dist,
    );
  }

  @override
  List<Object?> get props => [avgRating, ratingCount, reviewCount, distribution];
}
