import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/network/paginated.dart';
import '../../../../core/usecases/usecase.dart';
import '../../data/models/collection_model.dart';
import '../repositories/catalog_repository.dart';
import 'catalog_params.dart';

class GetCollectionsUseCase implements UseCase<Paginated<CollectionModel>, CatalogListParams> {
  final CatalogRepository repository;

  GetCollectionsUseCase({required this.repository});

  @override
  Future<Either<Failure, Paginated<CollectionModel>>> call(CatalogListParams params) {
    return repository.getCollections(
      page: params.page,
      limit: params.limit,
      search: params.search,
    );
  }
}

class GetCollectionUseCase implements UseCase<CollectionModel, String> {
  final CatalogRepository repository;

  GetCollectionUseCase({required this.repository});

  @override
  Future<Either<Failure, CollectionModel>> call(String id) {
    return repository.getCollectionById(id);
  }
}
