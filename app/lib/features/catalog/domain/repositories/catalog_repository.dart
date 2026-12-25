import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/network/paginated.dart';
import '../../data/models/author_model.dart';
import '../../data/models/banner_model.dart';
import '../../data/models/book_extras_models.dart';
import '../../data/models/book_model.dart';
import '../../data/models/category_model.dart';
import '../../data/models/collection_model.dart';
import '../../data/models/review_model.dart';
import '../../data/models/search_result_model.dart';

abstract class CatalogRepository {
  Future<Either<Failure, Paginated<CatalogBookModel>>> getBooks({
    int page,
    int limit,
    String? search,
    String? categoryId,
    String? authorId,
    String? collectionId,
    String? format,
    String? accessType,
    String? sort,
    int? maxDurationSeconds,
  });
  Future<Either<Failure, CatalogBookModel>> getBookById(String id);
  Future<Either<Failure, List<CatalogBookModel>>> getPopularBooks({
    String period,
    String? format,
    String? categoryId,
    int? maxDurationSeconds,
    int limit,
  });
  Future<Either<Failure, List<CatalogBookModel>>> getSimilarBooks(
    String idOrSlug, {
    int limit,
  });
  Future<Either<Failure, BookChaptersModel>> getBookChapters(
    String bookId, {
    required String format,
  });

  Future<Either<Failure, SearchResultModel>> search(
    String q, {
    String type,
    int page,
    int limit,
  });
  Future<Either<Failure, List<SearchSuggestionModel>>> getSearchSuggestions(
    String q,
  );

  Future<Either<Failure, List<BannerModel>>> getBanners();
  Future<Either<Failure, List<CatalogBookModel>>> getNewBooks({
    int limit,
    String? format,
  });
  Future<Either<Failure, List<CatalogBookModel>>> getRecommendedBooks({
    int limit,
    String? format,
  });

  Future<Either<Failure, Paginated<AuthorModel>>> getAuthors({
    int page,
    int limit,
    String? search,
    String? sort,
  });
  Future<Either<Failure, AuthorModel>> getAuthorById(String id);
  Future<Either<Failure, AuthorFollowModel>> setAuthorFollow(
    String id, {
    required bool follow,
  });

  Future<Either<Failure, Paginated<CategoryModel>>> getCategories({
    int page,
    int limit,
    String? search,
  });
  Future<Either<Failure, CategoryModel>> getCategoryById(String id);

  Future<Either<Failure, Paginated<CollectionModel>>> getCollections({
    int page,
    int limit,
    String? search,
  });
  Future<Either<Failure, CollectionModel>> getCollectionById(String id);

  Future<Either<Failure, Paginated<ReviewModel>>> getReviews(
    String bookId, {
    int page,
    int limit,
    int? rating,
  });
  Future<Either<Failure, ReviewSummaryModel>> getReviewSummary(String bookId);
  Future<Either<Failure, void>> putMyReview(
    String bookId, {
    required int rating,
    String? text,
  });
  Future<Either<Failure, void>> deleteMyReview(String bookId);
}
