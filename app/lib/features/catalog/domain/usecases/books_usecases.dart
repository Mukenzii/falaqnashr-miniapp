import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/network/paginated.dart';
import '../../../../core/usecases/usecase.dart';
import '../../data/models/book_model.dart';
import '../repositories/catalog_repository.dart';
import 'catalog_params.dart';

class GetBooksUseCase
    implements UseCase<Paginated<CatalogBookModel>, BooksQueryParams> {
  final CatalogRepository repository;

  GetBooksUseCase({required this.repository});

  @override
  Future<Either<Failure, Paginated<CatalogBookModel>>> call(
    BooksQueryParams params,
  ) {
    return repository.getBooks(
      page: params.page,
      limit: params.limit,
      search: params.search,
      categoryId: params.categoryId,
      authorId: params.authorId,
      collectionId: params.collectionId,
      format: params.format,
      accessType: params.accessType,
      sort: params.sort,
      maxDurationSeconds: params.maxDurationSeconds,
    );
  }
}

/// `GET /books/popular` — "Eng ko'p tinglangan/o'qilgan" (davr bo'yicha).
class GetPopularBooksUseCase {
  final CatalogRepository repository;

  GetPopularBooksUseCase({required this.repository});

  Future<Either<Failure, List<CatalogBookModel>>> call({
    String period = '30d',
    String? format,
    String? categoryId,
    int? maxDurationSeconds,
    int limit = 10,
  }) => repository.getPopularBooks(
    period: period,
    format: format,
    categoryId: categoryId,
    maxDurationSeconds: maxDurationSeconds,
    limit: limit,
  );
}

class GetBookUseCase implements UseCase<CatalogBookModel, String> {
  final CatalogRepository repository;

  GetBookUseCase({required this.repository});

  @override
  Future<Either<Failure, CatalogBookModel>> call(String id) {
    return repository.getBookById(id);
  }
}
