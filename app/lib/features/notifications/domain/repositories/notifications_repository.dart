import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../data/models/notification_model.dart';

abstract class NotificationsRepository {
  Future<Either<Failure, List<NotificationModel>>> getNotifications({
    int page,
    int limit,
    String? filter,
  });
  Future<Either<Failure, int>> getUnreadCount();
  Future<Either<Failure, void>> markAsRead(String id);
  Future<Either<Failure, void>> markAllAsRead();
  Future<Either<Failure, NotificationPreferences>> getPreferences();
  Future<Either<Failure, void>> updatePreferences(NotificationPreferences prefs);
}
