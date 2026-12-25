import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/network/paginated.dart';
import '../../../../core/usecases/usecase.dart';
import '../../data/models/category_model.dart';
import '../repositories/catalog_repository.dart';
import 'catalog_params.dart';

class GetCategoriesUseCase implements UseCase<Paginated<CategoryModel>, CatalogListParams> {
  final CatalogRepository repository;

  GetCategoriesUseCase({required this.repository});

  @override
  Future<Either<Failure, Paginated<CategoryModel>>> call(CatalogListParams params) {
    return repository.getCategories(
      page: params.page,
      limit: params.limit,
      search: params.search,
    );
  }
}

class GetCategoryUseCase implements UseCase<CategoryModel, String> {
  final CatalogRepository repository;

  GetCategoryUseCase({required this.repository});

  @override
  Future<Either<Failure, CategoryModel>> call(String id) {
    return repository.getCategoryById(id);
  }
}
