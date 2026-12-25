import '../../../../core/utils/localized_text.dart';
import '../../../subscriptions/data/models/subscription_plan_model.dart'
    show parseFormats;
import '../../../subscriptions/domain/payment_provider.dart';
import '../../../subscriptions/domain/subscription_catalog.dart';
import '../../domain/purchase_record.dart';

/// `GET /payments/me` elementi / `GET /payments/:id` (BACKEND_API §3.32,
/// swagger `PaymentListItemDto` / `PaymentDetailDto`):
/// `{ id, kind: SUBSCRIPTION|BOOK, title{i18n}, amount, originalAmount,
/// discountAmount, currency, status: PAID|FAILED|REFUNDED, paymentMethod,
/// createdAt, planId, tier, periodDays, periodMonths, validFrom, validTo,
/// bookId, coverUrl, formats[] }` + tafsilotda `transactionId, account,
/// promoCode, total`.
class PaymentModel {
  const PaymentModel._(this.record);

  final PurchaseRecord record;

  /// Yaroqsiz element (id yoki tur yo'q) → `null`.
  static PaymentModel? tryParse(Object? raw, String lang) {
    if (raw is! Map) return null;
    final json = raw.cast<String, dynamic>();
    final id = json['id']?.toString() ?? '';
    final kind = switch (json['kind']?.toString().toUpperCase()) {
      'SUBSCRIPTION' => PurchaseKind.subscription,
      'BOOK' => PurchaseKind.book,
      _ => null,
    };
    if (id.isEmpty || kind == null) return null;

    DateTime? date(Object? v) =>
        v == null ? null : DateTime.tryParse(v.toString())?.toLocal();
    int? number(Object? v) => (v as num?)?.toInt();
    String? str(Object? v) {
      final s = v?.toString().trim();
      return s == null || s.isEmpty ? null : s;
    }

    final title = json['title'] == null
        ? null
        : LocalizedText.fromJson(json['title']);
    final months = number(json['periodMonths']);
    final days =
        number(json['periodDays']) ??
        (months != null && months > 0 ? PlanPeriod.ofMonths(months).days : 0);
    final total = number(json['total']);

    return PaymentModel._(
      PurchaseRecord(
        id: id,
        kind: kind,
        status: purchaseStatusFromCode(json['status']?.toString()),
        // `total` — chekdagi yakuniy summa; ro'yxatda `amount` (haqiqatda
        // to'langan, promokoddan keyin).
        amount: total ?? number(json['amount']),
        date: date(json['createdAt']),
        // `tier` bo'lmasa (admin to'ldirmagan tarif) — obuna/tarif kabi
        // `formats` dan (AUDIO → Gold), aks holda Gold chek Silver ko'rinardi.
        tier: kind == PurchaseKind.subscription
            ? tierFromCode(json['tier']?.toString()) ??
                  tierFromFormats(parseFormats(json['formats']))
            : tierFromCode(json['tier']?.toString()),
        periodDays: kind == PurchaseKind.subscription ? days : 0,
        planName: kind == PurchaseKind.subscription && title != null
            ? title
            : null,
        validUntil: date(json['validTo']),
        validFrom: date(json['validFrom']),
        bookId: str(json['bookId']),
        bookTitle: kind == PurchaseKind.book ? title?.localize(lang) : null,
        coverUrl: str(json['coverUrl']),
        formats: parseFormats(json['formats']),
        provider: PaymentProvider.values.firstWhere(
          (p) => p.code == json['paymentMethod']?.toString().toUpperCase(),
          orElse: () => PaymentProvider.payme,
        ),
        isPayment: true,
        transactionId: str(json['transactionId']),
        originalAmount: number(json['originalAmount']),
        discountAmount: number(json['discountAmount']),
      ),
    );
  }
}
