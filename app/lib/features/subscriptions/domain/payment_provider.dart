import '../../../core/services/payment_service.dart';

/// To'lov provayderi (BACKEND_API Q12). Hozircha faqat Payme; Octobank keyin
/// qo'shilishi mumkin — enum va [PaymentGateway] shu sabab kengaytiriladigan.
/// Click / Uzcard-Humo / avto-yangilash / IAP v2 da yo'q.
enum PaymentProvider {
  payme('PAYME', 'Payme'),
  octobank('OCTOBANK', 'Octobank');

  const PaymentProvider(this.code, this.label);

  /// Backend `paymentMethod` kodi.
  final String code;

  /// Ekrandagi nom (brend — tarjima qilinmaydi).
  final String label;
}

/// Buyurtma turi — provayder endpointlaridagi `type`.
enum PaymentOrderType {
  book('book'),
  subscription('subscription');

  const PaymentOrderType(this.code);
  final String code;
}

/// Provayderlar ustidagi yupqa qatlam. UI faqat shu bilan ishlaydi — yangi
/// provayder qo'shilganda faqat shu klass va [available] o'zgaradi.
class PaymentGateway {
  const PaymentGateway(this._service);

  final PaymentService _service;

  /// To'lov sahifasida ko'rsatiladigan usullar (tartib bilan).
  static const List<PaymentProvider> available = [PaymentProvider.payme];

  static PaymentProvider get defaultProvider => available.first;

  /// PENDING buyurtma uchun checkout havolasi.
  Future<Uri> checkoutUri(
    PaymentProvider provider, {
    required PaymentOrderType type,
    required String orderId,
  }) async {
    switch (provider) {
      case PaymentProvider.payme:
        final url = await _service.getPaymeCheckoutUrl(
          type: type.code,
          orderId: orderId,
        );
        return Uri.parse(url);
      case PaymentProvider.octobank:
        throw UnsupportedError('Octobank hali ulanmagan');
    }
  }

  /// Buyurtma to'landimi (polling / ilovaga qaytganda).
  Future<bool> isPaid(
    PaymentProvider provider, {
    required PaymentOrderType type,
    required String orderId,
  }) async => (await status(provider, type: type, orderId: orderId)).isPaid;

  /// Holat + berilgan yong'oq (`acornsAwarded`).
  Future<({bool isPaid, bool isFailed, int? acornsAwarded})> status(
    PaymentProvider provider, {
    required PaymentOrderType type,
    required String orderId,
  }) {
    switch (provider) {
      case PaymentProvider.payme:
        return _service.paymeOrderStatus(type: type.code, orderId: orderId);
      case PaymentProvider.octobank:
        throw UnsupportedError('Octobank hali ulanmagan');
    }
  }
}
