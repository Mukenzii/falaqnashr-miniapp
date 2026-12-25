import '../../../../core/errors/api_exception.dart';
import '../../../../core/network/dio_client.dart';
import '../../../../core/network/paginated.dart';
import '../../../catalog/data/models/book_model.dart';
import '../models/library_models.dart';

/// Library endpoints (BACKEND_API §3.18–§3.20, §3.27) — all require Bearer.
abstract class LibraryRemoteDataSource {
  Future<Paginated<CatalogBookModel>> getLibrary({
    LibraryTab tab,
    int page,
    int limit,
  });

  /// `GET /library` + har kitobning `myProgress`i.
  Future<LibraryPageModel> getLibraryPage({LibraryTab tab, int page, int limit});

  /// `GET /library/counts`.
  Future<LibraryCounts> getCounts();

  /// `GET /library/continue[?format=EBOOK|AUDIO]` — `null`: davom etadigan
  /// kitob yo'q.
  Future<ContinueReadingModel?> getContinueReading({String? format});

  Future<void> saveBook(String bookId);
  Future<void> unsaveBook(String bookId);

  Future<ProgressModel> putProgress({
    required String bookId,
    required String format,
    required int position,
    required double percent,
    int? chapterIndex,
    int? printPage,
    DateTime? clientUpdatedAt,
  });
  Future<List<ProgressModel>> getProgress(String bookId);

  Future<BookmarkModel> createBookmark(
    String bookId, {
    required String format,
    required int position,
    String? note,
    int? chapterIndex,
    double? percent,
    BookmarkLocator? locator,
  });
  Future<List<BookmarkModel>> getBookmarks(String bookId);
  Future<void> deleteBookmark(String id);
}

class LibraryRemoteDataSourceImpl implements LibraryRemoteDataSource {
  final DioClient dioClient;

  LibraryRemoteDataSourceImpl(this.dioClient);

  Map<String, dynamic> _unwrap(dynamic responseData) {
    if (responseData is Map<String, dynamic>) {
      final data = responseData['data'];
      if (data is Map<String, dynamic>) return data;
      return responseData;
    }
    throw ApiException(message: "Response bo'sh");
  }

  /// Foiz serverga o'nlik son sifatida (2 xona) — 94.5 ni 95 ga yaxlitlash
  /// kitobni xato "tugatildi" qilardi (BACKEND_API §3.18).
  static double _percent(double v) =>
      (v.clamp(0, 100) * 100).roundToDouble() / 100;

  Future<Map<String, dynamic>> _getLibraryJson(
    LibraryTab tab,
    int page,
    int limit,
  ) async {
    final response = await dioClient.get(
      url: '/api/v1/library',
      queryParams: {'page': page, 'limit': limit, 'tab': tab.apiValue},
    );
    return _unwrap(response.data);
  }

  @override
  Future<Paginated<CatalogBookModel>> getLibrary({
    LibraryTab tab = LibraryTab.all,
    int page = 1,
    int limit = 20,
  }) async {
    final json = await _getLibraryJson(tab, page, limit);
    return Paginated<CatalogBookModel>.fromJson(
      json,
      CatalogBookModel.fromJson,
    );
  }

  @override
  Future<LibraryPageModel> getLibraryPage({
    LibraryTab tab = LibraryTab.all,
    int page = 1,
    int limit = 20,
  }) async {
    return LibraryPageModel.fromJson(await _getLibraryJson(tab, page, limit));
  }

  @override
  Future<LibraryCounts> getCounts() async {
    final response = await dioClient.get(url: '/api/v1/library/counts');
    return LibraryCounts.fromJson(_unwrap(response.data));
  }

  @override
  Future<ContinueReadingModel?> getContinueReading({String? format}) async {
    try {
      final response = await dioClient.get(
        url: '/api/v1/library/continue',
        queryParams: format == null ? null : {'format': format},
      );
      final raw = response.data;
      final data = raw is Map<String, dynamic> ? raw['data'] : null;
      // data: null — hech narsa o'qilmagan
      if (data is! Map<String, dynamic>) return null;
      return ContinueReadingModel.fromJson(data);
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<void> saveBook(String bookId) async {
    await dioClient.post(url: '/api/v1/books/$bookId/save');
  }

  @override
  Future<void> unsaveBook(String bookId) async {
    await dioClient.delete(url: '/api/v1/books/$bookId/save');
  }

  @override
  Future<ProgressModel> putProgress({
    required String bookId,
    required String format,
    required int position,
    required double percent,
    int? chapterIndex,
    int? printPage,
    DateTime? clientUpdatedAt,
  }) async {
    // UpsertProgressDto (staging Swagger, 2026-10-30): format, position,
    // percent (o'nlik), chapterIndex?, printPage?, clientUpdatedAt?, deviceId?.
    // Server `forbidNonWhitelisted` — boshqa maydon yuborilmaydi.
    final response = await dioClient.request(
      method: 'PUT',
      url: '/api/v1/books/$bookId/progress',
      data: {
        'format': format,
        'position': position < 0 ? 0 : position,
        'percent': _percent(percent),
        if (chapterIndex != null && chapterIndex >= 0)
          'chapterIndex': chapterIndex,
        if (printPage != null && printPage >= 1) 'printPage': printPage,
        if (clientUpdatedAt != null)
          'clientUpdatedAt': clientUpdatedAt.toUtc().toIso8601String(),
      },
    );
    return ProgressModel.fromJson(_unwrap(response.data));
  }

  @override
  Future<BookmarkModel> createBookmark(
    String bookId, {
    required String format,
    required int position,
    String? note,
    int? chapterIndex,
    double? percent,
    BookmarkLocator? locator,
  }) async {
    final response = await dioClient.post(
      url: '/api/v1/books/$bookId/bookmarks',
      data: {
        'format': format,
        'position': position < 0 ? 0 : position,
        if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
        if (chapterIndex != null && chapterIndex >= 0)
          'chapterIndex': chapterIndex,
        if (percent != null) 'percent': _percent(percent),
        if (locator != null) 'locator': locator.toJson(),
      },
    );
    return BookmarkModel.fromJson(_unwrap(response.data));
  }

  @override
  Future<List<BookmarkModel>> getBookmarks(String bookId) async {
    final response = await dioClient.get(
      url: '/api/v1/books/$bookId/bookmarks',
    );
    final raw = response.data;
    final data = raw is Map<String, dynamic> ? raw['data'] : null;
    if (data is List) {
      return data
          .whereType<Map<String, dynamic>>()
          .map(BookmarkModel.fromJson)
          .toList();
    }
    return const [];
  }

  @override
  Future<void> deleteBookmark(String id) async {
    await dioClient.delete(url: '/api/v1/bookmarks/$id');
  }

  @override
  Future<List<ProgressModel>> getProgress(String bookId) async {
    final response = await dioClient.get(url: '/api/v1/books/$bookId/progress');
    final raw = response.data;
    final data = raw is Map<String, dynamic> ? raw['data'] : null;
    if (data is List) {
      return data
          .whereType<Map<String, dynamic>>()
          .map(ProgressModel.fromJson)
          .toList();
    }
    return const [];
  }
}
