import '../../../../core/errors/api_exception.dart';
import '../../../../core/network/dio_client.dart';
import '../models/notification_model.dart';

abstract class NotificationsRemoteDataSource {
  /// `GET /notifications/me?page&limit&filter` — [filter]: `unread` |
  /// `news` | `achievements` (berilmasa — barchasi).
  Future<List<NotificationModel>> getNotifications({
    int page = 1,
    int limit = 20,
    String? filter,
  });
  Future<int> getUnreadCount();
  Future<void> markAsRead(String id);
  Future<void> markAllAsRead();
  Future<NotificationPreferences> getPreferences();
  Future<void> updatePreferences(NotificationPreferences prefs);
}

class NotificationsRemoteDataSourceImpl implements NotificationsRemoteDataSource {
  final DioClient dioClient;

  NotificationsRemoteDataSourceImpl(this.dioClient);

  Map<String, dynamic> _unwrap(dynamic responseData) {
    if (responseData is Map<String, dynamic>) {
      final data = responseData['data'];
      if (data is Map<String, dynamic>) return data;
    }
    throw ApiException(message: "Response bo'sh");
  }

  @override
  Future<List<NotificationModel>> getNotifications({
    int page = 1,
    int limit = 20,
    String? filter,
  }) async {
    try {
      final response = await dioClient.get(
        url: '/api/v1/notifications/me',
        queryParams: {
          'page': page,
          'limit': limit,
          'filter': ?filter,
        },
      );
      final data = _unwrap(response.data);
      final items = data['items'];
      if (items is List) {
        return items
            .whereType<Map<String, dynamic>>()
            .map(NotificationModel.fromJson)
            .toList();
      }
      return const [];
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<int> getUnreadCount() async {
    try {
      final response = await dioClient.get(
        url: '/api/v1/notifications/me/unread-count',
      );
      final data = _unwrap(response.data);
      return (data['count'] as num?)?.toInt() ?? 0;
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<void> markAsRead(String id) async {
    try {
      await dioClient.patch(url: '/api/v1/notifications/$id/read');
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<void> markAllAsRead() async {
    try {
      await dioClient.post(url: '/api/v1/notifications/read-all');
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<NotificationPreferences> getPreferences() async {
    try {
      final response = await dioClient.get(
        url: '/api/v1/notifications/preferences',
      );
      return NotificationPreferences.fromJson(_unwrap(response.data));
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<void> updatePreferences(NotificationPreferences prefs) async {
    try {
      await dioClient.put(
        url: '/api/v1/notifications/preferences',
        data: prefs.toJson(),
      );
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }
}
