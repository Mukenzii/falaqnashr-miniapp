import 'package:dartz/dartz.dart';
import '../../../../core/errors/api_exception.dart';
import '../../../../core/errors/failures.dart';
import '../../domain/repositories/notifications_repository.dart';
import '../datasources/notifications_remote_datasource.dart';
import '../models/notification_model.dart';

class NotificationsRepositoryImpl implements NotificationsRepository {
  final NotificationsRemoteDataSource remoteDataSource;

  NotificationsRepositoryImpl({required this.remoteDataSource});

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
      return const Left(ServerFailure(message: 'Kutilmagan xatolik'));
    }
  }

  @override
  Future<Either<Failure, List<NotificationModel>>> getNotifications({
    int page = 1,
    int limit = 20,
    String? filter,
  }) => _guard(
    () => remoteDataSource.getNotifications(
      page: page,
      limit: limit,
      filter: filter,
    ),
  );

  @override
  Future<Either<Failure, int>> getUnreadCount() =>
      _guard(() => remoteDataSource.getUnreadCount());

  @override
  Future<Either<Failure, void>> markAsRead(String id) =>
      _guard(() => remoteDataSource.markAsRead(id));

  @override
  Future<Either<Failure, void>> markAllAsRead() =>
      _guard(() => remoteDataSource.markAllAsRead());

  @override
  Future<Either<Failure, NotificationPreferences>> getPreferences() =>
      _guard(() => remoteDataSource.getPreferences());

  @override
  Future<Either<Failure, void>> updatePreferences(NotificationPreferences prefs) =>
      _guard(() => remoteDataSource.updatePreferences(prefs));
}
