import '../../../../core/errors/api_exception.dart';
import '../../../../core/network/dio_client.dart';
import '../models/subscription_plan_model.dart';
import '../models/user_subscription_model.dart';

/// Obuna endpointlari (doc §7). Plans ochiq; subscribe/confirm — Bearer.
abstract class SubscriptionsRemoteDataSource {
  Future<List<SubscriptionPlanModel>> getPlans();

  /// PENDING obuna yaratadi → subscription id qaytaradi.
  Future<String> subscribe(String planId);

  /// To'lov (hozir mock) → ACTIVE.
  Future<void> confirm(String subscriptionId);

  /// Foydalanuvchining faol (ACTIVE, muddati o'tmagan) obunasi bormi.
  Future<bool> hasActive();

  /// `GET /subscriptions/me` — foydalanuvchining barcha obunalari.
  Future<List<UserSubscriptionModel>> getMe();

  /// `POST /subscriptions/cancel` — faol obunani bekor qilish (muddat oxirigacha amal qiladi).
  Future<void> cancel();

  /// `POST /subscriptions/restore` — to'langan, lekin faollashmagan
  /// buyurtmalarni tiklaydi. Javob: `{ items: [..GET /subscriptions/me..],
  /// restoredCount }`.
  Future<SubscriptionRestoreResult> restore();
}

/// `POST /subscriptions/restore` natijasi.
typedef SubscriptionRestoreResult = ({
  List<UserSubscriptionModel> items,
  int restoredCount,
});

class SubscriptionsRemoteDataSourceImpl
    implements SubscriptionsRemoteDataSource {
  final DioClient dioClient;

  SubscriptionsRemoteDataSourceImpl(this.dioClient);

  @override
  Future<List<SubscriptionPlanModel>> getPlans() async {
    try {
      final response = await dioClient.get(url: '/api/v1/subscriptions/plans');
      final raw = response.data;
      final data = raw is Map<String, dynamic> ? raw['data'] : null;
      if (data is List) {
        return data
            .whereType<Map<String, dynamic>>()
            .map(SubscriptionPlanModel.fromJson)
            .toList();
      }
      return const [];
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<String> subscribe(String planId) async {
    try {
      final response = await dioClient.post(
        url: '/api/v1/subscriptions/subscribe',
        data: {'planId': planId},
      );
      final raw = response.data;
      final data = raw is Map<String, dynamic> ? raw['data'] : null;
      String? id;
      if (data is Map<String, dynamic>) {
        id = (data['id'] ?? data['subscriptionId']) as String?;
      } else if (raw is Map<String, dynamic>) {
        id = (raw['id'] ?? raw['subscriptionId']) as String?;
      }
      if (id == null || id.isEmpty) {
        throw ApiException(message: "Obuna yaratilmadi");
      }
      return id;
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<void> confirm(String subscriptionId) async {
    try {
      await dioClient.post(
        url: '/api/v1/subscriptions/$subscriptionId/confirm',
      );
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<bool> hasActive() async {
    final subs = await getMe();
    return subs.any((s) => s.isActive);
  }

  @override
  Future<List<UserSubscriptionModel>> getMe() async {
    try {
      final response = await dioClient.get(url: '/api/v1/subscriptions/me');
      final raw = response.data;
      final data = raw is Map<String, dynamic> ? raw['data'] : null;
      if (data is! List) return const [];
      return data
          .whereType<Map<String, dynamic>>()
          .map(UserSubscriptionModel.fromJson)
          .toList();
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<SubscriptionRestoreResult> restore() async {
    try {
      final response = await dioClient.post(
        url: '/api/v1/subscriptions/restore',
      );
      final raw = response.data;
      final data = raw is Map<String, dynamic> ? raw['data'] : null;
      // Hujjatda "massiv (+restoredCount)"; jonli server `{items, restoredCount}`.
      final list = data is Map ? data['items'] : data;
      final items = list is List
          ? list
                .whereType<Map<String, dynamic>>()
                .map(UserSubscriptionModel.fromJson)
                .toList()
          : const <UserSubscriptionModel>[];
      final count = data is Map
          ? (data['restoredCount'] as num?)?.toInt()
          : null;
      return (items: items, restoredCount: count ?? 0);
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<void> cancel() async {
    try {
      await dioClient.post(url: '/api/v1/subscriptions/cancel');
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }
}
