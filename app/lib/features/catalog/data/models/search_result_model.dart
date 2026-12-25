import 'package:equatable/equatable.dart';

import '../../../../core/network/paginated.dart';
import '../../../../core/utils/localized_text.dart';
import 'book_model.dart';

/// `GET /search?q=&type=all|ebook|audio|authors&page&limit` javobi
/// (BACKEND_API §3.22):
/// `{ counts, authors: [SearchAuthor], books: { items: [{book, match}], meta } }`.
class SearchResultModel extends Equatable {
  final SearchCounts counts;
  final List<SearchAuthorModel> authors;
  final Paginated<SearchBookHit> books;

  const SearchResultModel({
    required this.counts,
    required this.authors,
    required this.books,
  });

  factory SearchResultModel.fromJson(Map<String, dynamic> json) {
    final rawAuthors = json['authors'];
    final rawBooks = json['books'];
    return SearchResultModel(
      counts: SearchCounts.fromJson(
        json['counts'] is Map<String, dynamic>
            ? json['counts'] as Map<String, dynamic>
            : const {},
      ),
      authors: rawAuthors is List
          ? rawAuthors
                .whereType<Map<String, dynamic>>()
                .map(SearchAuthorModel.fromJson)
                .toList()
          : const [],
      books: rawBooks is Map<String, dynamic>
          ? Paginated.fromJson(rawBooks, SearchBookHit.fromJson)
          : const Paginated(items: [], meta: PaginationMeta()),
    );
  }

  @override
  List<Object?> get props => [counts, authors, books];
}

/// Tab sanoqlari. Jonli serverda `all` — mos kelgan **kitoblar** soni
/// (mualliflar alohida `authors` da).
class SearchCounts extends Equatable {
  final int all;
  final int ebook;
  final int audio;
  final int authors;

  const SearchCounts({
    this.all = 0,
    this.ebook = 0,
    this.audio = 0,
    this.authors = 0,
  });

  factory SearchCounts.fromJson(Map<String, dynamic> json) {
    int n(String k) => (json[k] as num?)?.toInt() ?? 0;
    return SearchCounts(
      all: n('all'),
      ebook: n('ebook'),
      audio: n('audio'),
      authors: n('authors'),
    );
  }

  @override
  List<Object?> get props => [all, ebook, audio, authors];
}

/// Qidiruvdagi muallif: `{ id, name, photoUrl, initials, bookCount }`.
/// `photoUrl` bo'lmasa avatar bosh harflardan.
class SearchAuthorModel extends Equatable {
  final String id;
  final LocalizedText name;
  final String? initials;
  final String? photoUrl;
  final int bookCount;

  const SearchAuthorModel({
    required this.id,
    required this.name,
    this.initials,
    this.photoUrl,
    this.bookCount = 0,
  });

  factory SearchAuthorModel.fromJson(Map<String, dynamic> json) {
    return SearchAuthorModel(
      id: json['id'] as String? ?? '',
      name: LocalizedText.fromJson(json['name']),
      initials: json['initials'] as String?,
      photoUrl: json['photoUrl'] as String?,
      bookCount: (json['bookCount'] as num?)?.toInt() ?? 0,
    );
  }

  @override
  List<Object?> get props => [id, name, initials, photoUrl, bookCount];
}

/// Mos kelgan joy: `TITLE` (nomda, [ranges] — `[boshi, oxiri)`) yoki
/// `DESCRIPTION` ([snippet] — tavsifdagi parcha).
class SearchMatch extends Equatable {
  final String field;
  final String? snippet;
  final List<(int, int)> ranges;

  const SearchMatch({required this.field, this.snippet, this.ranges = const []});

  bool get inTitle => field.toUpperCase() == 'TITLE';
  bool get inDescription => field.toUpperCase() == 'DESCRIPTION';

  static SearchMatch? tryParse(dynamic json, String lang) {
    if (json is! Map<String, dynamic>) return null;
    final rawSnippet = json['snippet'];
    String? snippet;
    if (rawSnippet is String) {
      snippet = rawSnippet;
    } else if (rawSnippet is Map) {
      // Swagger'da `object` (LocalizedText) — jonli server satr beradi.
      snippet = LocalizedText.fromJson(rawSnippet).localize(lang);
    }
    final ranges = <(int, int)>[];
    final rawRanges = json['ranges'];
    if (rawRanges is List) {
      for (final r in rawRanges) {
        if (r is List && r.length >= 2) {
          final a = int.tryParse('${r[0]}');
          final b = int.tryParse('${r[1]}');
          if (a != null && b != null && b > a) ranges.add((a, b));
        }
      }
    }
    return SearchMatch(
      field: json['field'] as String? ?? '',
      snippet: snippet?.trim().isEmpty ?? true ? null : snippet!.trim(),
      ranges: ranges,
    );
  }

  @override
  List<Object?> get props => [field, snippet, ranges];
}

class SearchBookHit extends Equatable {
  final CatalogBookModel book;
  final SearchMatch? match;

  const SearchBookHit({required this.book, this.match});

  factory SearchBookHit.fromJson(Map<String, dynamic> json) {
    final raw = json['book'];
    return SearchBookHit(
      book: CatalogBookModel.fromJson(
        raw is Map<String, dynamic> ? raw : const {},
      ),
      // Snippet LocalizedText bo'lsa — `uz` (ekranda qayta lokalizatsiya
      // qilinmaydi; jonli server baribir satr qaytaradi).
      match: SearchMatch.tryParse(json['match'], 'uz'),
    );
  }

  @override
  List<Object?> get props => [book, match];
}

/// `GET /search/suggestions?q=` elementi: `CATEGORY` (id bilan) yoki `QUERY`.
class SearchSuggestionModel extends Equatable {
  final String type;
  final String? id;
  final LocalizedText label;

  const SearchSuggestionModel({required this.type, this.id, required this.label});

  bool get isCategory => type.toUpperCase() == 'CATEGORY' && (id?.isNotEmpty ?? false);

  factory SearchSuggestionModel.fromJson(Map<String, dynamic> json) {
    return SearchSuggestionModel(
      type: json['type'] as String? ?? 'QUERY',
      id: (json['id'] ?? json['categoryId']) as String?,
      label: LocalizedText.fromJson(json['label']),
    );
  }

  @override
  List<Object?> get props => [type, id, label];
}
