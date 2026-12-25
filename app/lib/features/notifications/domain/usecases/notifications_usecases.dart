import 'package:dartz/dartz.dart';
import '../../../../core/errors/failures.dart';
import '../../data/models/notification_model.dart';
import '../repositories/notifications_repository.dart';

class GetNotificationsUseCase {
  final NotificationsRepository repository;
  GetNotificationsUseCase({required this.repository});
  Future<Either<Failure, List<NotificationModel>>> call({
    int page = 1,
    int limit = 20,
    String? filter,
  }) => repository.getNotifications(page: page, limit: limit, filter: filter);
}

class GetUnreadCountUseCase {
  final NotificationsRepository repository;
  GetUnreadCountUseCase({required this.repository});
  Future<Either<Failure, int>> call() => repository.getUnreadCount();
}

class MarkAsReadUseCase {
  final NotificationsRepository repository;
  MarkAsReadUseCase({required this.repository});
  Future<Either<Failure, void>> call(String id) => repository.markAsRead(id);
}

class MarkAllAsReadUseCase {
  final NotificationsRepository repository;
  MarkAllAsReadUseCase({required this.repository});
  Future<Either<Failure, void>> call() => repository.markAllAsRead();
}

class GetNotificationPreferencesUseCase {
  final NotificationsRepository repository;
  GetNotificationPreferencesUseCase({required this.repository});
  Future<Either<Failure, NotificationPreferences>> call() =>
      repository.getPreferences();
}

class UpdateNotificationPreferencesUseCase {
  final NotificationsRepository repository;
  UpdateNotificationPreferencesUseCase({required this.repository});
  Future<Either<Failure, void>> call(NotificationPreferences prefs) =>
      repository.updatePreferences(prefs);
}
