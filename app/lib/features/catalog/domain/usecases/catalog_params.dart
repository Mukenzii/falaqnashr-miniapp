import 'package:equatable/equatable.dart';

/// Params for simple paginated lists (authors / categories / collections).
class CatalogListParams extends Equatable {
  final int page;
  final int limit;
  final String? search;

  /// Faqat mualliflar uchun: `popular` (`GET /authors?sort=popular`).
  /// Boshqa ro'yxatlarda yuborilmaydi (server noma'lum parametrni 400 qiladi).
  final String? sort;

  const CatalogListParams({
    this.page = 1,
    this.limit = 20,
    this.search,
    this.sort,
  });

  @override
  List<Object?> get props => [page, limit, search, sort];
}

/// Params for the books list, which supports extra filters.
class BooksQueryParams extends Equatable {
  final int page;
  final int limit;
  final String? search;
  final String? categoryId;
  final String? authorId;
  final String? collectionId;
  final String? format; // AUDIO | EBOOK
  final String? accessType; // FREE | SUBSCRIPTION | PURCHASE

  /// Server saralashi. Staging hozir faqat `popular` | `rating` ni qabul
  /// qiladi (hujjatda `newest`, `title`, `price_*` ham bor).
  final String? sort;

  /// Faqat shu davomiylikkacha audio ("1 soatgacha" — 3600).
  final int? maxDurationSeconds;

  const BooksQueryParams({
    this.page = 1,
    this.limit = 20,
    this.search,
    this.categoryId,
    this.authorId,
    this.collectionId,
    this.format,
    this.accessType,
    this.sort,
    this.maxDurationSeconds,
  });

  @override
  List<Object?> get props => [
    page,
    limit,
    search,
    categoryId,
    authorId,
    collectionId,
    format,
    accessType,
    sort,
    maxDurationSeconds,
  ];
}
