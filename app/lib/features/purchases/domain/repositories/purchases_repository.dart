import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../data/datasources/purchases_remote_datasource.dart'
    show PaymentsPage;
import '../../data/models/purchase_model.dart';

abstract class PurchasesRepository {
  Future<Either<Failure, PurchaseModel>> create(String bookId);
  Future<Either<Failure, PurchaseModel>> confirm(String purchaseId);
  Future<Either<Failure, List<PurchaseModel>>> getMine();
  Future<Either<Failure, PaymentsPage>> getPayments({
    String type = 'all',
    int page = 1,
    int limit = 50,
  });
  Future<Either<Failure, Map<String, dynamic>>> getPayment(String id);
}
