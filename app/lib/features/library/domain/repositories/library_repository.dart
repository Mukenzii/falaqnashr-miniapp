import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/network/paginated.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../data/models/library_models.dart';

abstract class LibraryRepository {
  Stream<void> get libraryChanges;

  Future<Either<Failure, Paginated<CatalogBookModel>>> getLibrary({
    LibraryTab tab,
    int page,
    int limit,
  });

  Future<Either<Failure, LibraryPageModel>> getLibraryPage({
    LibraryTab tab,
    int page,
    int limit,
  });

  Future<Either<Failure, LibraryCounts>> getCounts();

  Future<Either<Failure, ContinueReadingModel?>> getContinueReading({
    String? format,
  });

  Future<Either<Failure, void>> saveBook(String bookId);
  Future<Either<Failure, void>> unsaveBook(String bookId);

  Future<Either<Failure, ProgressModel>> putProgress({
    required String bookId,
    required String format,
    required int position,
    required double percent,
    int? chapterIndex,
    int? printPage,
    DateTime? clientUpdatedAt,
  });
  Future<Either<Failure, List<ProgressModel>>> getProgress(String bookId);

  Future<Either<Failure, BookmarkModel>> createBookmark(
    String bookId, {
    required String format,
    required int position,
    String? note,
    int? chapterIndex,
    double? percent,
    BookmarkLocator? locator,
  });
  Future<Either<Failure, List<BookmarkModel>>> getBookmarks(String bookId);
  Future<Either<Failure, void>> deleteBookmark(String id);
}
