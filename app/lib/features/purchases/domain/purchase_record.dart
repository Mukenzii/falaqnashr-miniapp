import '../../../core/utils/localized_text.dart';
import '../../subscriptions/domain/payment_provider.dart';
import '../../subscriptions/domain/subscription_catalog.dart';

enum PurchaseKind { subscription, book }

/// To'lov holati (`GET /payments/me`: `PAID | FAILED | REFUNDED`).
enum PurchaseStatus { paid, failed, refunded }

PurchaseStatus purchaseStatusFromCode(String? code) =>
    switch (code?.trim().toUpperCase()) {
      'FAILED' => PurchaseStatus.failed,
      'REFUNDED' => PurchaseStatus.refunded,
      _ => PurchaseStatus.paid,
    };

/// Xaridlar tarixi va chek uchun bitta yozuv (obuna yoki kitob).
///
/// Manba — `GET /payments/me` (ro'yxat) va `GET /payments/:id` (chek,
/// BACKEND_API §3.32). [isPayment] — [id] to'lov id'si (chek tafsilotini
/// serverdan olish mumkin); `false` bo'lsa yozuv obuna/buyurtma ma'lumotidan
/// yasalgan (masalan "Joriy obuna" kartasi yoki to'lovdan keyingi chek).
/// PDF chek yo'q — chek ilovada chiziladi.
class PurchaseRecord {
  const PurchaseRecord({
    required this.id,
    required this.kind,
    this.status = PurchaseStatus.paid,
    this.amount,
    this.date,
    this.tier,
    this.periodDays = 0,
    this.planName,
    this.validUntil,
    this.bookId,
    this.bookTitle,
    this.coverUrl,
    this.formats = const [],
    this.provider = PaymentProvider.payme,
    this.isPayment = false,
    this.transactionId,
    this.validFrom,
    this.originalAmount,
    this.discountAmount,
  });

  final String id;
  final PurchaseKind kind;
  final PurchaseStatus status;

  /// So'mda. Noma'lum (tarif o'chirilgan) bo'lsa — null.
  final int? amount;

  /// To'lov / obuna yaratilgan vaqt.
  final DateTime? date;

  // ── Obuna ──
  final SubTier? tier;
  final int periodDays;

  /// Daraja aniqlanmasa ko'rsatiladigan backend nomi.
  final LocalizedText? planName;
  final DateTime? validUntil;

  // ── Kitob ──
  final String? bookId;
  final String? bookTitle;
  final String? coverUrl;

  /// Kitob formatlari: `EBOOK` / `AUDIO`.
  final List<String> formats;

  /// To'lov usuli (`paymentMethod`); v2 da yagona provayder — Payme (Q12).
  final PaymentProvider provider;

  /// [id] — `GET /payments/:id` uchun to'lov id'si.
  final bool isPayment;

  /// Chekdagi tranzaksiya raqami (`FN-YYMMDD-NNNNN`), faqat tafsilotda.
  final String? transactionId;

  /// Obuna davri boshlanishi (`validFrom`).
  final DateTime? validFrom;

  /// Chegirmagacha summa va chegirma (promokod hozircha yo'q — odatda 0).
  final int? originalAmount;
  final int? discountAmount;

  /// Server chek tafsiloti bilan to'ldirilgan nusxa (bo'sh maydonlar
  /// avvalgisidan qoladi).
  PurchaseRecord mergedWith(PurchaseRecord d) => PurchaseRecord(
    id: id,
    kind: kind,
    status: d.status,
    amount: d.amount ?? amount,
    date: d.date ?? date,
    tier: d.tier ?? tier,
    periodDays: d.periodDays > 0 ? d.periodDays : periodDays,
    planName: d.planName ?? planName,
    validUntil: d.validUntil ?? validUntil,
    bookId: d.bookId ?? bookId,
    bookTitle: d.bookTitle ?? bookTitle,
    coverUrl: d.coverUrl ?? coverUrl,
    formats: d.formats.isNotEmpty ? d.formats : formats,
    provider: d.provider,
    isPayment: isPayment || d.isPayment,
    transactionId: d.transactionId ?? transactionId,
    validFrom: d.validFrom ?? validFrom,
    originalAmount: d.originalAmount ?? originalAmount,
    discountAmount: d.discountAmount ?? discountAmount,
  );

  bool get isSubscription => kind == PurchaseKind.subscription;

  Map<String, dynamic> toJson() => {
    'id': id,
    'kind': kind.name,
    'status': status.name,
    'amount': amount,
    'date': date?.toIso8601String(),
    'tier': tier?.name,
    'periodDays': periodDays,
    'planName': planName?.toJson(),
    'validUntil': validUntil?.toIso8601String(),
    'bookId': bookId,
    'bookTitle': bookTitle,
    'coverUrl': coverUrl,
    'formats': formats,
    'provider': provider.name,
    'isPayment': isPayment,
    'transactionId': transactionId,
    'validFrom': validFrom?.toIso8601String(),
    'originalAmount': originalAmount,
    'discountAmount': discountAmount,
  };

  static PurchaseRecord? tryFromJson(Object? raw) {
    if (raw is! Map) return null;
    final json = raw.cast<String, dynamic>();
    final id = json['id'];
    final kind = PurchaseKind.values.asNameMap()[json['kind']];
    if (id is! String || kind == null) return null;
    DateTime? date(Object? v) =>
        v is String ? DateTime.tryParse(v)?.toLocal() : null;
    return PurchaseRecord(
      id: id,
      kind: kind,
      status:
          PurchaseStatus.values.asNameMap()[json['status']] ??
          PurchaseStatus.paid,
      amount: (json['amount'] as num?)?.toInt(),
      date: date(json['date']),
      tier: SubTier.values.asNameMap()[json['tier']],
      periodDays: (json['periodDays'] as num?)?.toInt() ?? 0,
      planName: json['planName'] == null
          ? null
          : LocalizedText.fromJson(json['planName']),
      validUntil: date(json['validUntil']),
      bookId: json['bookId'] as String?,
      bookTitle: json['bookTitle'] as String?,
      coverUrl: json['coverUrl'] as String?,
      formats:
          (json['formats'] as List?)?.whereType<String>().toList() ?? const [],
      provider:
          PaymentProvider.values.asNameMap()[json['provider']] ??
          PaymentProvider.payme,
      isPayment: json['isPayment'] == true,
      transactionId: json['transactionId'] as String?,
      validFrom: date(json['validFrom']),
      originalAmount: (json['originalAmount'] as num?)?.toInt(),
      discountAmount: (json['discountAmount'] as num?)?.toInt(),
    );
  }
}
