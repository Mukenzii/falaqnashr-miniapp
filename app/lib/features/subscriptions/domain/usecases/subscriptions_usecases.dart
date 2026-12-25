import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../data/datasources/subscriptions_remote_datasource.dart'
    show SubscriptionRestoreResult;
import '../../data/models/subscription_plan_model.dart';
import '../../data/models/user_subscription_model.dart';
import '../repositories/subscriptions_repository.dart';

class GetPlansUseCase {
  final SubscriptionsRepository repository;
  GetPlansUseCase({required this.repository});

  Future<Either<Failure, List<SubscriptionPlanModel>>> call() =>
      repository.getPlans();
}

class SubscribeUseCase {
  final SubscriptionsRepository repository;
  SubscribeUseCase({required this.repository});

  Future<Either<Failure, String>> call(String planId) =>
      repository.subscribe(planId);
}

class ConfirmSubscriptionUseCase {
  final SubscriptionsRepository repository;
  ConfirmSubscriptionUseCase({required this.repository});

  Future<Either<Failure, void>> call(String subscriptionId) =>
      repository.confirm(subscriptionId);
}

class HasActiveSubscriptionUseCase {
  final SubscriptionsRepository repository;
  HasActiveSubscriptionUseCase({required this.repository});

  Future<Either<Failure, bool>> call() => repository.hasActive();
}

class GetMySubscriptionUseCase {
  final SubscriptionsRepository repository;
  GetMySubscriptionUseCase({required this.repository});

  Future<Either<Failure, List<UserSubscriptionModel>>> call() =>
      repository.getMe();
}

class CancelSubscriptionUseCase {
  final SubscriptionsRepository repository;
  CancelSubscriptionUseCase({required this.repository});

  Future<Either<Failure, void>> call() => repository.cancel();
}

/// "Tiklash" — `POST /subscriptions/restore`.
class RestoreSubscriptionsUseCase {
  final SubscriptionsRepository repository;
  RestoreSubscriptionsUseCase({required this.repository});

  Future<Either<Failure, SubscriptionRestoreResult>> call() =>
      repository.restore();
}
