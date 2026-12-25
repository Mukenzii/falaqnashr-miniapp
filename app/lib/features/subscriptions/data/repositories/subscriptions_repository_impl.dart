import 'package:dartz/dartz.dart';
import '../../../../core/errors/api_exception.dart';
import '../../../../core/errors/failures.dart';
import '../../domain/repositories/subscriptions_repository.dart';
import '../datasources/subscriptions_remote_datasource.dart';
import '../models/subscription_plan_model.dart';
import '../models/user_subscription_model.dart';

class SubscriptionsRepositoryImpl implements SubscriptionsRepository {
  final SubscriptionsRemoteDataSource remoteDataSource;

  SubscriptionsRepositoryImpl({required this.remoteDataSource});

  Future<Either<Failure, T>> _guard<T>(Future<T> Function() action) async {
    try {
      return Right(await action());
    } on ApiException catch (e) {
      return Left(
        ServerFailure(
          message: e.message,
          statusCode: e.statusCode,
          code: e.code,
          data: e.data,
        ),
      );
    } catch (_) {
      return const Left(ServerFailure(message: 'Kutilmagan xatolik yuz berdi'));
    }
  }

  @override
  Future<Either<Failure, List<SubscriptionPlanModel>>> getPlans() =>
      _guard(() => remoteDataSource.getPlans());

  @override
  Future<Either<Failure, String>> subscribe(String planId) =>
      _guard(() => remoteDataSource.subscribe(planId));

  @override
  Future<Either<Failure, void>> confirm(String subscriptionId) =>
      _guard(() => remoteDataSource.confirm(subscriptionId));

  @override
  Future<Either<Failure, bool>> hasActive() =>
      _guard(() => remoteDataSource.hasActive());

  @override
  Future<Either<Failure, List<UserSubscriptionModel>>> getMe() =>
      _guard(() => remoteDataSource.getMe());

  @override
  Future<Either<Failure, void>> cancel() =>
      _guard(() => remoteDataSource.cancel());

  @override
  Future<Either<Failure, SubscriptionRestoreResult>> restore() =>
      _guard(() => remoteDataSource.restore());
}
