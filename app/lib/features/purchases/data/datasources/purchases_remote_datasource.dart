import '../../../../core/errors/api_exception.dart';
import '../../../../core/network/dio_client.dart';
import '../models/purchase_model.dart';

/// Xarid endpointlari (doc §7) — Bearer kerak.
abstract class PurchasesRemoteDataSource {
  /// PENDING xarid yaratadi (narx snapshot bilan).
  Future<PurchaseModel> create(String bookId);

  /// To'lov (hozir mock) → PAID.
  Future<PurchaseModel> confirm(String purchaseId);

  Future<List<PurchaseModel>> getMine();

  /// `GET /payments/me?type=all|subscription|book&page&limit` — to'lovlar
  /// tarixi (eng yangisi birinchi). Elementlar xom JSON (til bo'yicha
  /// [PaymentModel] da o'qiladi).
  Future<PaymentsPage> getPayments({
    String type = 'all',
    int page = 1,
    int limit = 50,
  });

  /// `GET /payments/:id` — chek tafsiloti.
  Future<Map<String, dynamic>> getPayment(String id);
}

/// `GET /payments/me` sahifasi.
typedef PaymentsPage = ({List<Map<String, dynamic>> items, bool hasNextPage});

class PurchasesRemoteDataSourceImpl implements PurchasesRemoteDataSource {
  final DioClient dioClient;

  PurchasesRemoteDataSourceImpl(this.dioClient);

  PurchaseModel _one(dynamic responseData) {
    final data = responseData is Map<String, dynamic> ? responseData['data'] : null;
    if (data is Map<String, dynamic>) return PurchaseModel.fromJson(data);
    throw ApiException(message: "Response bo'sh");
  }

  @override
  Future<PurchaseModel> create(String bookId) async {
    try {
      final response = await dioClient.post(
        url: '/api/v1/purchases',
        data: {'bookId': bookId},
      );
      return _one(response.data);
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<PurchaseModel> confirm(String purchaseId) async {
    try {
      final response =
          await dioClient.post(url: '/api/v1/purchases/$purchaseId/confirm');
      return _one(response.data);
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<List<PurchaseModel>> getMine() async {
    try {
      final response = await dioClient.get(url: '/api/v1/purchases/me');
      final raw = response.data;
      final data = raw is Map<String, dynamic> ? raw['data'] : null;
      if (data is List) {
        return data
            .whereType<Map<String, dynamic>>()
            .map(PurchaseModel.fromJson)
            .toList();
      }
      return const [];
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<PaymentsPage> getPayments({
    String type = 'all',
    int page = 1,
    int limit = 50,
  }) async {
    try {
      final response = await dioClient.get(
        url: '/api/v1/payments/me',
        queryParams: {'type': type, 'page': page, 'limit': limit},
      );
      final raw = response.data;
      final data = raw is Map<String, dynamic> ? raw['data'] : null;
      final list = data is Map ? data['items'] : data;
      final meta = data is Map ? data['meta'] : null;
      return (
        items: list is List
            ? list.whereType<Map<String, dynamic>>().toList()
            : const <Map<String, dynamic>>[],
        hasNextPage: meta is Map && meta['hasNextPage'] == true,
      );
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  @override
  Future<Map<String, dynamic>> getPayment(String id) async {
    try {
      final response = await dioClient.get(url: '/api/v1/payments/$id');
      final raw = response.data;
      final data = raw is Map<String, dynamic> ? raw['data'] : null;
      if (data is Map<String, dynamic>) return data;
      throw ApiException(message: "Response bo'sh");
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }
}
