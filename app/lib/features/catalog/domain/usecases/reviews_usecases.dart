import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../../../core/network/paginated.dart';
import '../../data/models/review_model.dart';
import '../repositories/catalog_repository.dart';

class GetReviewsUseCase {
  final CatalogRepository repository;
  GetReviewsUseCase({required this.repository});

  Future<Either<Failure, Paginated<ReviewModel>>> call(
    String bookId, {
    int page = 1,
    int limit = 20,
    int? rating,
  }) => repository.getReviews(bookId, page: page, limit: limit, rating: rating);
}

class PutMyReviewUseCase {
  final CatalogRepository repository;
  PutMyReviewUseCase({required this.repository});

  Future<Either<Failure, void>> call(
    String bookId, {
    required int rating,
    String? text,
  }) =>
      repository.putMyReview(bookId, rating: rating, text: text);
}

class DeleteMyReviewUseCase {
  final CatalogRepository repository;
  DeleteMyReviewUseCase({required this.repository});

  Future<Either<Failure, void>> call(String bookId) =>
      repository.deleteMyReview(bookId);
}
