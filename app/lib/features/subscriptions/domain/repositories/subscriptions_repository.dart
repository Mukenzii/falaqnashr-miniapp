import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../data/datasources/subscriptions_remote_datasource.dart'
    show SubscriptionRestoreResult;
import '../../data/models/subscription_plan_model.dart';
import '../../data/models/user_subscription_model.dart';

abstract class SubscriptionsRepository {
  Future<Either<Failure, List<SubscriptionPlanModel>>> getPlans();
  Future<Either<Failure, String>> subscribe(String planId);
  Future<Either<Failure, void>> confirm(String subscriptionId);
  Future<Either<Failure, bool>> hasActive();
  Future<Either<Failure, List<UserSubscriptionModel>>> getMe();
  Future<Either<Failure, void>> cancel();
  Future<Either<Failure, SubscriptionRestoreResult>> restore();
}
