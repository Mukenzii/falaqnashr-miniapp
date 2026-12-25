import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../data/datasources/purchases_remote_datasource.dart'
    show PaymentsPage;
import '../../data/models/purchase_model.dart';
import '../repositories/purchases_repository.dart';

class CreatePurchaseUseCase {
  final PurchasesRepository repository;
  CreatePurchaseUseCase({required this.repository});

  Future<Either<Failure, PurchaseModel>> call(String bookId) =>
      repository.create(bookId);
}

class ConfirmPurchaseUseCase {
  final PurchasesRepository repository;
  ConfirmPurchaseUseCase({required this.repository});

  Future<Either<Failure, PurchaseModel>> call(String purchaseId) =>
      repository.confirm(purchaseId);
}

class GetMyPurchasesUseCase {
  final PurchasesRepository repository;
  GetMyPurchasesUseCase({required this.repository});

  Future<Either<Failure, List<PurchaseModel>>> call() => repository.getMine();
}

/// `GET /payments/me` — to'lovlar tarixi (sahifalangan).
class GetMyPaymentsUseCase {
  final PurchasesRepository repository;
  GetMyPaymentsUseCase({required this.repository});

  Future<Either<Failure, PaymentsPage>> call({
    String type = 'all',
    int page = 1,
    int limit = 50,
  }) => repository.getPayments(type: type, page: page, limit: limit);
}

/// `GET /payments/:id` — chek tafsiloti.
class GetPaymentUseCase {
  final PurchasesRepository repository;
  GetPaymentUseCase({required this.repository});

  Future<Either<Failure, Map<String, dynamic>>> call(String id) =>
      repository.getPayment(id);
}
