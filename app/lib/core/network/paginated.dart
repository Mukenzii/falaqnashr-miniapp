import 'package:equatable/equatable.dart';

/// `meta` block of a paginated list response (MOBILE_FLUTTER doc §1).
class PaginationMeta extends Equatable {
  final int total;
  final int page;
  final int limit;
  final int totalPages;
  final bool hasNextPage;
  final bool hasPrevPage;

  const PaginationMeta({
    this.total = 0,
    this.page = 1,
    this.limit = 20,
    this.totalPages = 1,
    this.hasNextPage = false,
    this.hasPrevPage = false,
  });

  factory PaginationMeta.fromJson(Map<String, dynamic> json) {
    return PaginationMeta(
      total: json['total'] as int? ?? 0,
      page: json['page'] as int? ?? 1,
      limit: json['limit'] as int? ?? 20,
      totalPages: json['totalPages'] as int? ?? 1,
      hasNextPage: json['hasNextPage'] as bool? ?? false,
      hasPrevPage: json['hasPrevPage'] as bool? ?? false,
    );
  }

  @override
  List<Object?> get props => [total, page, limit, totalPages, hasNextPage, hasPrevPage];
}

/// Generic wrapper for a paginated `data` payload: `{ items: [...], meta: {...} }`.
class Paginated<T> extends Equatable {
  final List<T> items;
  final PaginationMeta meta;

  const Paginated({required this.items, required this.meta});

  factory Paginated.fromJson(
    Map<String, dynamic> json,
    T Function(Map<String, dynamic>) fromItem,
  ) {
    final rawItems = (json['items'] as List?) ?? const [];
    return Paginated(
      items: rawItems
          .whereType<Map<String, dynamic>>()
          .map(fromItem)
          .toList(),
      meta: PaginationMeta.fromJson(
        json['meta'] as Map<String, dynamic>? ?? const {},
      ),
    );
  }

  @override
  List<Object?> get props => [items, meta];
}
