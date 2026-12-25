import 'package:dartz/dartz.dart';

import '../../../../core/errors/failures.dart';
import '../../data/models/author_model.dart';
import '../../data/models/book_extras_models.dart';
import '../../data/models/book_model.dart';
import '../../data/models/search_result_model.dart';
import '../repositories/catalog_repository.dart';

/// `GET /books/:idOrSlug/similar` — "O'xshash kitoblar".
class GetSimilarBooksUseCase {
  final CatalogRepository repository;
  GetSimilarBooksUseCase({required this.repository});

  Future<Either<Failure, List<CatalogBookModel>>> call(
    String idOrSlug, {
    int limit = 12,
  }) =>
      repository.getSimilarBooks(idOrSlug, limit: limit);
}

/// `GET /books/:id/chapters?format=AUDIO|EBOOK`.
class GetBookChaptersUseCase {
  final CatalogRepository repository;
  GetBookChaptersUseCase({required this.repository});

  Future<Either<Failure, BookChaptersModel>> call(
    String bookId, {
    required String format,
  }) =>
      repository.getBookChapters(bookId, format: format);
}

/// `GET /search` — [type]: `all | ebook | audio | authors`.
class SearchCatalogUseCase {
  final CatalogRepository repository;
  SearchCatalogUseCase({required this.repository});

  Future<Either<Failure, SearchResultModel>> call(
    String q, {
    String type = 'all',
    int page = 1,
    int limit = 20,
  }) =>
      repository.search(q, type: type, page: page, limit: limit);
}

/// `GET /search/suggestions` — "Balki shularni qidirgansiz".
class GetSearchSuggestionsUseCase {
  final CatalogRepository repository;
  GetSearchSuggestionsUseCase({required this.repository});

  Future<Either<Failure, List<SearchSuggestionModel>>> call(String q) =>
      repository.getSearchSuggestions(q);
}

/// `POST/DELETE /authors/:id/follow`.
class SetAuthorFollowUseCase {
  final CatalogRepository repository;
  SetAuthorFollowUseCase({required this.repository});

  Future<Either<Failure, AuthorFollowModel>> call(
    String authorId, {
    required bool follow,
  }) =>
      repository.setAuthorFollow(authorId, follow: follow);
}

/// `GET /books/:id/reviews/summary` — reyting taqsimoti.
class GetReviewSummaryUseCase {
  final CatalogRepository repository;
  GetReviewSummaryUseCase({required this.repository});

  Future<Either<Failure, ReviewSummaryModel>> call(String bookId) =>
      repository.getReviewSummary(bookId);
}
