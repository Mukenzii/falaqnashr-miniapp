import '../../../../core/errors/api_exception.dart';
import '../../../../core/network/dio_client.dart';
import '../../../../core/network/paginated.dart';
import '../models/author_model.dart';
import '../models/banner_model.dart';
import '../models/book_extras_models.dart';
import '../models/book_model.dart';
import '../models/category_model.dart';
import '../models/collection_model.dart';
import '../models/review_model.dart';
import '../models/search_result_model.dart';

/// Catalog is public (no token required) — MOBILE_FLUTTER doc §5.
abstract class CatalogRemoteDataSource {
  Future<Paginated<CatalogBookModel>> getBooks({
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
  Future<CatalogBookModel> getBookById(String id);

  /// `GET /books/popular?period=&format=&categoryId=&maxDurationSeconds=&limit=`
  /// — davr ichida haqiqiy tinglash/o'qish daqiqalari bo'yicha (massiv).
  /// `period`: `7d` | `30d` | `90d` | `all`. Filtrlar agregatdan oldin
  /// qo'llanadi ("janrdagi eng ko'p tinglangan 10 ta").
  Future<List<CatalogBookModel>> getPopularBooks({
    String period,
    String? format,
    String? categoryId,
    int? maxDurationSeconds,
    int limit,
  });

  /// `GET /books/:idOrSlug/similar?limit=` — "O'xshash kitoblar" (massiv).
  Future<List<CatalogBookModel>> getSimilarBooks(String idOrSlug, {int limit});

  /// `GET /books/:id/chapters?format=` — ochiq boblar ro'yxati.
  Future<BookChaptersModel> getBookChapters(
    String bookId, {
    required String format,
  });

  /// `GET /search` — kitob + muallif qidiruvi (sanoqlar, moslik joyi).
  Future<SearchResultModel> search(
    String q, {
    String type,
    int page,
    int limit,
  });
  Future<List<SearchSuggestionModel>> getSearchSuggestions(String q);

  // Home (Main) sections — MOBILE_FLUTTER doc §5 "Bosh sahifa".
  Future<List<BannerModel>> getBanners();

  /// [format] — `AUDIO` | `EBOOK` (ixtiyoriy; berilmasa hamma kitoblar).
  Future<List<CatalogBookModel>> getNewBooks({int limit, String? format});
  Future<List<CatalogBookModel>> getRecommendedBooks({
    int limit,
    String? format,
  });

  /// [sort] — faqat `popular` (pinlar + `readersCount`↓).
  Future<Paginated<AuthorModel>> getAuthors({
    int page,
    int limit,
    String? search,
    String? sort,
  });
  Future<AuthorModel> getAuthorById(String id);

  /// `POST` (follow) / `DELETE` (unfollow) `/authors/:id/follow` — token shart.
  Future<AuthorFollowModel> setAuthorFollow(String id, {required bool follow});

  Future<Paginated<CategoryModel>> getCategories({
    int page,
    int limit,
    String? search,
  });
  Future<CategoryModel> getCategoryById(String id);

  Future<Paginated<CollectionModel>> getCollections({
    int page,
    int limit,
    String? search,
  });
  Future<CollectionModel> getCollectionById(String id);

  // Reviews — doc §10. List is public; my-review mutations require Bearer.
  /// [rating] — faqat shu bahodagi (1–5) sharhlar (server filtri).
  Future<Paginated<ReviewModel>> getReviews(
    String bookId, {
    int page,
    int limit,
    int? rating,
  });
  Future<ReviewSummaryModel> getReviewSummary(String bookId);
  Future<void> putMyReview(String bookId, {required int rating, String? text});
  Future<void> deleteMyReview(String bookId);
}

class CatalogRemoteDataSourceImpl implements CatalogRemoteDataSource {
  final DioClient dioClient;

  CatalogRemoteDataSourceImpl(this.dioClient);

  // ── helpers ───────────────────────────────────────────────────────────────

  Map<String, dynamic> _unwrap(dynamic responseData) {
    if (responseData is Map<String, dynamic>) {
      final data = responseData['data'];
      if (data is Map<String, dynamic>) return data;
      return responseData;
    }
    throw ApiException(message: "Response bo'sh");
  }

  /// Some endpoints (banners, new, recommended) return `data` as a plain array.
  List<Map<String, dynamic>> _unwrapList(dynamic responseData) {
    dynamic data = responseData;
    if (responseData is Map<String, dynamic>) {
      data = responseData['data'] ?? responseData;
    }
    if (data is List) {
      return data.whereType<Map<String, dynamic>>().toList();
    }
    return const [];
  }

  Future<List<T>> _getArray<T>({
    required String url,
    Map<String, dynamic>? query,
    required T Function(Map<String, dynamic>) fromItem,
  }) async {
    try {
      final response = await dioClient.get(url: url, queryParams: query);
      return _unwrapList(response.data).map(fromItem).toList();
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  Map<String, dynamic> _listQuery({
    required int page,
    required int limit,
    String? search,
    Map<String, dynamic>? extra,
  }) {
    return {
      'page': page,
      'limit': limit,
      if (search != null && search.trim().isNotEmpty) 'search': search.trim(),
      ...?extra,
    };
  }

  Future<Paginated<T>> _getList<T>({
    required String url,
    required Map<String, dynamic> query,
    required T Function(Map<String, dynamic>) fromItem,
  }) async {
    try {
      final response = await dioClient.get(url: url, queryParams: query);
      final data = _unwrap(response.data);
      return Paginated<T>.fromJson(data, fromItem);
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  Future<T> _getOne<T>({
    required String url,
    required T Function(Map<String, dynamic>) fromItem,
  }) async {
    try {
      final response = await dioClient.get(url: url);
      final data = _unwrap(response.data);
      return fromItem(data);
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  // ── books ───────────────────────────────────────────────────────────────

  @override
  Future<Paginated<CatalogBookModel>> getBooks({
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
  }) {
    return _getList(
      url: '/api/v1/books',
      query: _listQuery(
        page: page,
        limit: limit,
        search: search,
        extra: {
          'categoryId': ?categoryId,
          'authorId': ?authorId,
          'collectionId': ?collectionId,
          'format': ?format,
          'accessType': ?accessType,
          'sort': ?sort,
          'maxDurationSeconds': ?maxDurationSeconds,
        },
      ),
      fromItem: CatalogBookModel.fromJson,
    );
  }

  @override
  Future<List<CatalogBookModel>> getPopularBooks({
    String period = '30d',
    String? format,
    String? categoryId,
    int? maxDurationSeconds,
    int limit = 10,
  }) => _getArray(
    url: '/api/v1/books/popular',
    query: {
      'period': period,
      'format': ?format,
      'categoryId': ?categoryId,
      'maxDurationSeconds': ?maxDurationSeconds,
      'limit': limit,
    },
    fromItem: CatalogBookModel.fromJson,
  );

  @override
  Future<CatalogBookModel> getBookById(String id) =>
      _getOne(url: '/api/v1/books/$id', fromItem: CatalogBookModel.fromJson);

  @override
  Future<List<CatalogBookModel>> getSimilarBooks(
    String idOrSlug, {
    int limit = 12,
  }) => _getArray(
    url: '/api/v1/books/$idOrSlug/similar',
    query: {'limit': limit},
    fromItem: CatalogBookModel.fromJson,
  );

  @override
  Future<BookChaptersModel> getBookChapters(
    String bookId, {
    required String format,
  }) async {
    try {
      final response = await dioClient.get(
        url: '/api/v1/books/$bookId/chapters',
        queryParams: {'format': format},
      );
      return BookChaptersModel.fromJson(_unwrap(response.data));
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  // ── search ──────────────────────────────────────────────────────────────

  @override
  Future<SearchResultModel> search(
    String q, {
    String type = 'all',
    int page = 1,
    int limit = 20,
  }) async {
    try {
      final response = await dioClient.get(
        url: '/api/v1/search',
        queryParams: {
          'q': q.trim(),
          'type': type,
          'page': page,
          'limit': limit,
        },
      );
      return SearchResultModel.fromJson(_unwrap(response.data));
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<List<SearchSuggestionModel>> getSearchSuggestions(String q) async {
    try {
      final response = await dioClient.get(
        url: '/api/v1/search/suggestions',
        queryParams: {'q': q.trim()},
      );
      final raw = _unwrap(response.data)['suggestions'];
      if (raw is! List) return const [];
      return raw
          .whereType<Map<String, dynamic>>()
          .map(SearchSuggestionModel.fromJson)
          .where((s) => !s.label.isEmpty)
          .toList();
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<List<BannerModel>> getBanners() =>
      _getArray(url: '/api/v1/banners', fromItem: BannerModel.fromJson);

  @override
  Future<List<CatalogBookModel>> getNewBooks({
    int limit = 10,
    String? format,
  }) => _getArray(
    url: '/api/v1/books/new',
    query: {'limit': limit, 'format': ?format},
    fromItem: CatalogBookModel.fromJson,
  );

  @override
  Future<List<CatalogBookModel>> getRecommendedBooks({
    int limit = 10,
    String? format,
  }) => _getArray(
    url: '/api/v1/books/recommended',
    query: {'limit': limit, 'format': ?format},
    fromItem: CatalogBookModel.fromJson,
  );

  // ── authors ───────────────────────────────────────────────────────────────

  @override
  Future<Paginated<AuthorModel>> getAuthors({
    int page = 1,
    int limit = 20,
    String? search,
    String? sort,
  }) {
    return _getList(
      url: '/api/v1/authors',
      query: _listQuery(
        page: page,
        limit: limit,
        search: search,
        extra: {'sort': ?sort},
      ),
      fromItem: AuthorModel.fromJson,
    );
  }

  @override
  Future<AuthorModel> getAuthorById(String id) =>
      _getOne(url: '/api/v1/authors/$id', fromItem: AuthorModel.fromJson);

  @override
  Future<AuthorFollowModel> setAuthorFollow(
    String id, {
    required bool follow,
  }) async {
    try {
      final response = await dioClient.request(
        method: follow ? 'POST' : 'DELETE',
        url: '/api/v1/authors/$id/follow',
      );
      return AuthorFollowModel.fromJson(_unwrap(response.data));
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  // ── categories ──────────────────────────────────────────────────────────

  @override
  Future<Paginated<CategoryModel>> getCategories({
    int page = 1,
    int limit = 20,
    String? search,
  }) {
    return _getList(
      url: '/api/v1/categories',
      query: _listQuery(page: page, limit: limit, search: search),
      fromItem: CategoryModel.fromJson,
    );
  }

  @override
  Future<CategoryModel> getCategoryById(String id) =>
      _getOne(url: '/api/v1/categories/$id', fromItem: CategoryModel.fromJson);

  // ── collections ─────────────────────────────────────────────────────────

  @override
  Future<Paginated<CollectionModel>> getCollections({
    int page = 1,
    int limit = 20,
    String? search,
  }) {
    return _getList(
      url: '/api/v1/collections',
      query: _listQuery(page: page, limit: limit, search: search),
      fromItem: CollectionModel.fromJson,
    );
  }

  @override
  Future<CollectionModel> getCollectionById(String id) => _getOne(
    url: '/api/v1/collections/$id',
    fromItem: CollectionModel.fromJson,
  );

  // ── reviews ───────────────────────────────────────────────────────────────

  @override
  Future<Paginated<ReviewModel>> getReviews(
    String bookId, {
    int page = 1,
    int limit = 20,
    int? rating,
  }) {
    return _getList(
      url: '/api/v1/books/$bookId/reviews',
      query: _listQuery(page: page, limit: limit, extra: {'rating': ?rating}),
      fromItem: ReviewModel.fromJson,
    );
  }

  @override
  Future<ReviewSummaryModel> getReviewSummary(String bookId) => _getOne(
    url: '/api/v1/books/$bookId/reviews/summary',
    fromItem: ReviewSummaryModel.fromJson,
  );

  @override
  Future<void> putMyReview(
    String bookId, {
    required int rating,
    String? text,
  }) async {
    try {
      await dioClient.request(
        method: 'PUT',
        url: '/api/v1/books/$bookId/reviews/my',
        data: {
          'rating': rating,
          if (text != null && text.trim().isNotEmpty) 'text': text.trim(),
        },
      );
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<void> deleteMyReview(String bookId) async {
    try {
      await dioClient.delete(url: '/api/v1/books/$bookId/reviews/my');
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }
}
