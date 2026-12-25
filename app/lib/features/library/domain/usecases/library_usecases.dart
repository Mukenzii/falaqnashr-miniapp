import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/network/paginated.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../data/models/library_models.dart';
import '../repositories/library_repository.dart';

class GetLibraryUseCase {
  final LibraryRepository repository;
  GetLibraryUseCase({required this.repository});

  Future<Either<Failure, Paginated<CatalogBookModel>>> call({
    LibraryTab tab = LibraryTab.all,
    int page = 1,
    int limit = 20,
  }) => repository.getLibrary(tab: tab, page: page, limit: limit);

  /// Kitoblar + har birining `myProgress`i (kutubxona sahifasi).
  Future<Either<Failure, LibraryPageModel>> withProgress({
    LibraryTab tab = LibraryTab.all,
    int page = 1,
    int limit = 20,
  }) => repository.getLibraryPage(tab: tab, page: page, limit: limit);

  /// `GET /library/counts` — tab yorliqlaridagi sonlar.
  Future<Either<Failure, LibraryCounts>> counts() => repository.getCounts();
}

class GetContinueReadingUseCase {
  final LibraryRepository repository;
  GetContinueReadingUseCase({required this.repository});

  /// [format] — `EBOOK`/`AUDIO`: shu formatda progressi eng yangi kitob.
  Future<Either<Failure, ContinueReadingModel?>> call({String? format}) =>
      repository.getContinueReading(format: format);
}

class SaveBookUseCase {
  final LibraryRepository repository;
  SaveBookUseCase({required this.repository});

  Future<Either<Failure, void>> call(String bookId) =>
      repository.saveBook(bookId);
}

class UnsaveBookUseCase {
  final LibraryRepository repository;
  UnsaveBookUseCase({required this.repository});

  Future<Either<Failure, void>> call(String bookId) =>
      repository.unsaveBook(bookId);
}

class PutProgressUseCase {
  final LibraryRepository repository;
  PutProgressUseCase({required this.repository});

  Future<Either<Failure, ProgressModel>> call({
    required String bookId,
    required String format,
    required int position,
    required double percent,
    int? chapterIndex,
    int? printPage,
    DateTime? clientUpdatedAt,
  }) => repository.putProgress(
    bookId: bookId,
    format: format,
    position: position,
    percent: percent,
    chapterIndex: chapterIndex,
    printPage: printPage,
    clientUpdatedAt: clientUpdatedAt,
  );
}

class GetProgressUseCase {
  final LibraryRepository repository;
  GetProgressUseCase({required this.repository});

  Future<Either<Failure, List<ProgressModel>>> call(String bookId) =>
      repository.getProgress(bookId);
}

class CreateBookmarkUseCase {
  final LibraryRepository repository;
  CreateBookmarkUseCase({required this.repository});

  Future<Either<Failure, BookmarkModel>> call(
    String bookId, {
    required String format,
    required int position,
    String? note,
    int? chapterIndex,
    double? percent,
    BookmarkLocator? locator,
  }) => repository.createBookmark(
    bookId,
    format: format,
    position: position,
    note: note,
    chapterIndex: chapterIndex,
    percent: percent,
    locator: locator,
  );
}

class GetBookmarksUseCase {
  final LibraryRepository repository;
  GetBookmarksUseCase({required this.repository});

  Future<Either<Failure, List<BookmarkModel>>> call(String bookId) =>
      repository.getBookmarks(bookId);
}

class DeleteBookmarkUseCase {
  final LibraryRepository repository;
  DeleteBookmarkUseCase({required this.repository});

  Future<Either<Failure, void>> call(String id) =>
      repository.deleteBookmark(id);
}
