import 'package:dartz/dartz.dart';
import 'package:easy_localization/easy_localization.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/errors/api_exception.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/network/paginated.dart';
import '../../domain/repositories/catalog_repository.dart';
import '../datasources/catalog_remote_datasource.dart';
import '../models/author_model.dart';
import '../models/banner_model.dart';
import '../models/book_extras_models.dart';
import '../models/book_model.dart';
import '../models/category_model.dart';
import '../models/collection_model.dart';
import '../models/review_model.dart';
import '../models/search_result_model.dart';

class CatalogRepositoryImpl implements CatalogRepository {
  final CatalogRemoteDataSource remoteDataSource;

  CatalogRepositoryImpl({required this.remoteDataSource});

  /// Runs [action] and maps exceptions to [Failure].
  Future<Either<Failure, T>> _guard<T>(Future<T> Function() action) async {
    try {
      return Right(await action());
    } on ApiException catch (e) {
      return Left(
        ServerFailure(
          message: e.message,
          statusCode: e.statusCode,
          code: e.code,
          data: e.data,
        ),
      );
    } catch (_) {
      return Left(ServerFailure(message: LocaleKeys.errors_unexpected.tr()));
    }
  }

  @override
  Future<Either<Failure, Paginated<CatalogBookModel>>> getBooks({
    int page = 1,
    int limit = 20,
    String? search,
    String? categoryId,
    String? authorId,
    String? collectionId,
    String? format,
    String? accessType,
    String? sort,
    int? maxDurationSeconds,
  }) => _guard(
    () => remoteDataSource.getBooks(
      page: page,
      limit: limit,
      search: search,
      categoryId: categoryId,
      authorId: authorId,
      collectionId: collectionId,
      format: format,
      accessType: accessType,
      sort: sort,
      maxDurationSeconds: maxDurationSeconds,
    ),
  );

  @override
  Future<Either<Failure, List<CatalogBookModel>>> getPopularBooks({
    String period = '30d',
    String? format,
    String? categoryId,
    int? maxDurationSeconds,
    int limit = 10,
  }) => _guard(
    () => remoteDataSource.getPopularBooks(
      period: period,
      format: format,
      categoryId: categoryId,
      maxDurationSeconds: maxDurationSeconds,
      limit: limit,
    ),
  );

  @override
  Future<Either<Failure, CatalogBookModel>> getBookById(String id) =>
      _guard(() => remoteDataSource.getBookById(id));

  @override
  Future<Either<Failure, List<CatalogBookModel>>> getSimilarBooks(
    String idOrSlug, {
    int limit = 12,
  }) => _guard(() => remoteDataSource.getSimilarBooks(idOrSlug, limit: limit));

  @override
  Future<Either<Failure, BookChaptersModel>> getBookChapters(
    String bookId, {
    required String format,
  }) => _guard(() => remoteDataSource.getBookChapters(bookId, format: format));

  @override
  Future<Either<Failure, SearchResultModel>> search(
    String q, {
    String type = 'all',
    int page = 1,
    int limit = 20,
  }) => _guard(
    () => remoteDataSource.search(q, type: type, page: page, limit: limit),
  );

  @override
  Future<Either<Failure, List<SearchSuggestionModel>>> getSearchSuggestions(
    String q,
  ) => _guard(() => remoteDataSource.getSearchSuggestions(q));

  @override
  Future<Either<Failure, List<BannerModel>>> getBanners() =>
      _guard(() => remoteDataSource.getBanners());

  @override
  Future<Either<Failure, List<CatalogBookModel>>> getNewBooks({
    int limit = 10,
    String? format,
  }) =>
      _guard(() => remoteDataSource.getNewBooks(limit: limit, format: format));

  @override
  Future<Either<Failure, List<CatalogBookModel>>> getRecommendedBooks({
    int limit = 10,
    String? format,
  }) => _guard(
    () => remoteDataSource.getRecommendedBooks(limit: limit, format: format),
  );

  @override
  Future<Either<Failure, Paginated<AuthorModel>>> getAuthors({
    int page = 1,
    int limit = 20,
    String? search,
    String? sort,
  }) => _guard(
    () => remoteDataSource.getAuthors(
      page: page,
      limit: limit,
      search: search,
      sort: sort,
    ),
  );

  @override
  Future<Either<Failure, AuthorModel>> getAuthorById(String id) =>
      _guard(() => remoteDataSource.getAuthorById(id));

  @override
  Future<Either<Failure, AuthorFollowModel>> setAuthorFollow(
    String id, {
    required bool follow,
  }) => _guard(() => remoteDataSource.setAuthorFollow(id, follow: follow));

  @override
  Future<Either<Failure, Paginated<CategoryModel>>> getCategories({
    int page = 1,
    int limit = 20,
    String? search,
  }) => _guard(
    () => remoteDataSource.getCategories(
      page: page,
      limit: limit,
      search: search,
    ),
  );

  @override
  Future<Either<Failure, CategoryModel>> getCategoryById(String id) =>
      _guard(() => remoteDataSource.getCategoryById(id));

  @override
  Future<Either<Failure, Paginated<CollectionModel>>> getCollections({
    int page = 1,
    int limit = 20,
    String? search,
  }) => _guard(
    () => remoteDataSource.getCollections(
      page: page,
      limit: limit,
      search: search,
    ),
  );

  @override
  Future<Either<Failure, CollectionModel>> getCollectionById(String id) =>
      _guard(() => remoteDataSource.getCollectionById(id));

  @override
  Future<Either<Failure, Paginated<ReviewModel>>> getReviews(
    String bookId, {
    int page = 1,
    int limit = 20,
    int? rating,
  }) => _guard(
    () => remoteDataSource.getReviews(
      bookId,
      page: page,
      limit: limit,
      rating: rating,
    ),
  );

  @override
  Future<Either<Failure, ReviewSummaryModel>> getReviewSummary(String bookId) =>
      _guard(() => remoteDataSource.getReviewSummary(bookId));

  @override
  Future<Either<Failure, void>> putMyReview(
    String bookId, {
    required int rating,
    String? text,
  }) => _guard(
    () => remoteDataSource.putMyReview(bookId, rating: rating, text: text),
  );

  @override
  Future<Either<Failure, void>> deleteMyReview(String bookId) =>
      _guard(() => remoteDataSource.deleteMyReview(bookId));
}
