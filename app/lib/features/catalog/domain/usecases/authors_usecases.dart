import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/network/paginated.dart';
import '../../../../core/usecases/usecase.dart';
import '../../data/models/author_model.dart';
import '../repositories/catalog_repository.dart';
import 'catalog_params.dart';

class GetAuthorsUseCase implements UseCase<Paginated<AuthorModel>, CatalogListParams> {
  final CatalogRepository repository;

  GetAuthorsUseCase({required this.repository});

  @override
  Future<Either<Failure, Paginated<AuthorModel>>> call(CatalogListParams params) {
    return repository.getAuthors(
      page: params.page,
      limit: params.limit,
      search: params.search,
      sort: params.sort,
    );
  }
}

class GetAuthorUseCase implements UseCase<AuthorModel, String> {
  final CatalogRepository repository;

  GetAuthorUseCase({required this.repository});

  @override
  Future<Either<Failure, AuthorModel>> call(String id) {
    return repository.getAuthorById(id);
  }
}
