import 'dart:async';

import 'package:dartz/dartz.dart';
import 'package:easy_localization/easy_localization.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/errors/api_exception.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/network/paginated.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../domain/repositories/library_repository.dart';
import '../datasources/library_remote_datasource.dart';
import '../models/library_models.dart';

class LibraryRepositoryImpl implements LibraryRepository {
  final LibraryRemoteDataSource remoteDataSource;
  final _libraryChangesController = StreamController<void>.broadcast();

  LibraryRepositoryImpl({required this.remoteDataSource});

  @override
  Stream<void> get libraryChanges => _libraryChangesController.stream;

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
  Future<Either<Failure, Paginated<CatalogBookModel>>> getLibrary({
    LibraryTab tab = LibraryTab.all,
    int page = 1,
    int limit = 20,
  }) => _guard(
    () => remoteDataSource.getLibrary(tab: tab, page: page, limit: limit),
  );

  @override
  Future<Either<Failure, LibraryPageModel>> getLibraryPage({
    LibraryTab tab = LibraryTab.all,
    int page = 1,
    int limit = 20,
  }) => _guard(
    () => remoteDataSource.getLibraryPage(tab: tab, page: page, limit: limit),
  );

  @override
  Future<Either<Failure, LibraryCounts>> getCounts() =>
      _guard(() => remoteDataSource.getCounts());

  @override
  Future<Either<Failure, ContinueReadingModel?>> getContinueReading({
    String? format,
  }) => _guard(() => remoteDataSource.getContinueReading(format: format));

  @override
  Future<Either<Failure, void>> saveBook(String bookId) async {
    final result = await _guard(() => remoteDataSource.saveBook(bookId));
    result.fold((_) {}, (_) => _libraryChangesController.add(null));
    return result;
  }

  @override
  Future<Either<Failure, void>> unsaveBook(String bookId) async {
    final result = await _guard(() => remoteDataSource.unsaveBook(bookId));
    result.fold((_) {}, (_) => _libraryChangesController.add(null));
    return result;
  }

  @override
  Future<Either<Failure, ProgressModel>> putProgress({
    required String bookId,
    required String format,
    required int position,
    required double percent,
    int? chapterIndex,
    int? printPage,
    DateTime? clientUpdatedAt,
  }) async {
    final result = await _guard(
      () => remoteDataSource.putProgress(
        bookId: bookId,
        format: format,
        position: position,
        percent: percent,
        chapterIndex: chapterIndex,
        printPage: printPage,
        clientUpdatedAt: clientUpdatedAt,
      ),
    );
    result.fold((_) {}, (_) => _libraryChangesController.add(null));
    return result;
  }

  @override
  Future<Either<Failure, List<ProgressModel>>> getProgress(String bookId) =>
      _guard(() => remoteDataSource.getProgress(bookId));

  @override
  Future<Either<Failure, BookmarkModel>> createBookmark(
    String bookId, {
    required String format,
    required int position,
    String? note,
    int? chapterIndex,
    double? percent,
    BookmarkLocator? locator,
  }) => _guard(
    () => remoteDataSource.createBookmark(
      bookId,
      format: format,
      position: position,
      note: note,
      chapterIndex: chapterIndex,
      percent: percent,
      locator: locator,
    ),
  );

  @override
  Future<Either<Failure, List<BookmarkModel>>> getBookmarks(String bookId) =>
      _guard(() => remoteDataSource.getBookmarks(bookId));

  @override
  Future<Either<Failure, void>> deleteBookmark(String id) =>
      _guard(() => remoteDataSource.deleteBookmark(id));
}
