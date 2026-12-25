import '../../core/errors/api_exception.dart';
import '../../core/network/dio_client.dart';

class PaymentService {
  final DioClient dioClient;

  PaymentService(this.dioClient);

  /// POST /api/v1/payments/payme/checkout
  /// type: 'book' | 'subscription'
  Future<String> getPaymeCheckoutUrl({
    required String type,
    required String orderId,
  }) async {
    try {
      final response = await dioClient.post(
        url: '/api/v1/payments/payme/checkout',
        data: {'type': type, 'orderId': orderId},
      );
      final raw = response.data;
      final dataBlock = raw is Map<String, dynamic> ? raw['data'] : null;
      if (dataBlock is Map<String, dynamic>) {
        final checkoutUrl = dataBlock['checkoutUrl'] as String?;
        if (checkoutUrl != null && checkoutUrl.isNotEmpty) {
          return checkoutUrl;
        }
      }
      throw ApiException(
        message: "To'lov havolasi olinmadi (checkoutUrl topilmadi)",
      );
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }

  /// GET /api/v1/payments/payme/orders/:type/:orderId/status
  /// type: 'book' | 'subscription'
  Future<bool> checkPaymePaymentStatus({
    required String type,
    required String orderId,
  }) async => (await paymeOrderStatus(type: type, orderId: orderId)).isPaid;

  /// Holat + obuna uchun berilgan yong'oq (`acornsAwarded`, admin sozlaydi;
  /// javobda bo'lmasa `null`). `isFailed` — Payme bekor qildi yoki muddat
  /// o'tdi (`status: FAILED`): bu buyurtma endi to'lanmaydi, kutish to'xtaydi.
  /// Har to'lov urinishi yangi buyurtma ochadi — eski `FAILED` yangi
  /// urinishga ta'sir qilmaydi.
  Future<({bool isPaid, bool isFailed, int? acornsAwarded})> paymeOrderStatus({
    required String type,
    required String orderId,
  }) async {
    try {
      final response = await dioClient.get(
        url: '/api/v1/payments/payme/orders/$type/$orderId/status',
      );
      final raw = response.data;
      final dataBlock = raw is Map<String, dynamic> ? raw['data'] : null;
      if (dataBlock is Map<String, dynamic>) {
        final isPaid = dataBlock['isPaid'];
        final status = dataBlock['status']?.toString().toUpperCase();
        final acorns = dataBlock['acornsAwarded'];
        final paid = isPaid == true || status == 'PAID';
        return (
          isPaid: paid,
          isFailed:
              !paid &&
              (status == 'FAILED' ||
                  status == 'CANCELLED' ||
                  status == 'CANCELED'),
          acornsAwarded: acorns is num ? acorns.toInt() : null,
        );
      }
      return (isPaid: false, isFailed: false, acornsAwarded: null);
    } catch (e) {
      if (e is ApiException) rethrow;
      throw ApiException(message: e.toString());
    }
  }
}
