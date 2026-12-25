import 'package:dartz/dartz.dart';
import '../../../../core/errors/api_exception.dart';
import '../../../../core/errors/failures.dart';
import '../../domain/repositories/purchases_repository.dart';
import '../datasources/purchases_remote_datasource.dart';
import '../models/purchase_model.dart';

class PurchasesRepositoryImpl implements PurchasesRepository {
  final PurchasesRemoteDataSource remoteDataSource;

  PurchasesRepositoryImpl({required this.remoteDataSource});

  Future<Either<Failure, T>> _guard<T>(Future<T> Function() action) async {
    try {
      return Right(await action());
    } on ApiException catch (e) {
      return Left(ServerFailure(
        message: e.message,
        statusCode: e.statusCode,
        code: e.code,
        data: e.data,
      ));
    } catch (_) {
      return const Left(ServerFailure(message: 'Kutilmagan xatolik yuz berdi'));
    }
  }

  @override
  Future<Either<Failure, PurchaseModel>> create(String bookId) =>
      _guard(() => remoteDataSource.create(bookId));

  @override
  Future<Either<Failure, PurchaseModel>> confirm(String purchaseId) =>
      _guard(() => remoteDataSource.confirm(purchaseId));

  @override
  Future<Either<Failure, List<PurchaseModel>>> getMine() =>
      _guard(() => remoteDataSource.getMine());

  @override
  Future<Either<Failure, PaymentsPage>> getPayments({
    String type = 'all',
    int page = 1,
    int limit = 50,
  }) => _guard(
    () => remoteDataSource.getPayments(type: type, page: page, limit: limit),
  );

  @override
  Future<Either<Failure, Map<String, dynamic>>> getPayment(String id) =>
      _guard(() => remoteDataSource.getPayment(id));
}
