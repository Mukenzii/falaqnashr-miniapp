import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../data/models/banner_model.dart';
import '../../data/models/book_model.dart';
import '../repositories/catalog_repository.dart';

class GetBannersUseCase {
  final CatalogRepository repository;
  GetBannersUseCase({required this.repository});

  Future<Either<Failure, List<BannerModel>>> call() => repository.getBanners();
}

class GetNewBooksUseCase {
  final CatalogRepository repository;
  GetNewBooksUseCase({required this.repository});

  /// [format] — `AUDIO` | `EBOOK`; berilmasa hamma kitoblar (backend §home).
  Future<Either<Failure, List<CatalogBookModel>>> call({
    int limit = 10,
    String? format,
  }) =>
      repository.getNewBooks(limit: limit, format: format);
}

class GetRecommendedBooksUseCase {
  final CatalogRepository repository;
  GetRecommendedBooksUseCase({required this.repository});

  Future<Either<Failure, List<CatalogBookModel>>> call({
    int limit = 10,
    String? format,
  }) =>
      repository.getRecommendedBooks(limit: limit, format: format);
}
