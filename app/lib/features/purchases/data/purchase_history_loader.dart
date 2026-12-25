import '../../../core/network/http_cache.dart';
import '../../../core/storage/bloc_cache.dart';
import '../../../injection_container.dart';
import '../../subscriptions/data/models/subscription_plan_model.dart';
import '../../subscriptions/data/models/user_subscription_model.dart';
import '../../subscriptions/domain/subscription_catalog.dart';
import '../../subscriptions/domain/usecases/subscriptions_usecases.dart';
import '../domain/purchase_record.dart';
import '../domain/usecases/purchases_usecases.dart';
import 'models/payment_model.dart';

/// Xaridlar tarixi: yozuvlar (yangisi birinchi) + joriy obuna.
class PurchaseHistory {
  const PurchaseHistory({required this.records, this.current});

  final List<PurchaseRecord> records;

  /// Amaldagi faol obuna ("Joriy obuna · Silver 1 oy" kartasi).
  final PurchaseRecord? current;

  bool get isEmpty => records.isEmpty;

  Map<String, dynamic> toJson() => {
    'records': records.map((r) => r.toJson()).toList(),
    'current': current?.toJson(),
  };

  static PurchaseHistory? tryFromJson(Map<String, dynamic>? json) {
    if (json == null || json['records'] is! List) return null;
    return PurchaseHistory(
      records: (json['records'] as List)
          .map(PurchaseRecord.tryFromJson)
          .whereType<PurchaseRecord>()
          .toList(),
      current: PurchaseRecord.tryFromJson(json['current']),
    );
  }
}

/// Xaridlar tarixi: to'lovlar — `GET /payments/me` (server yig'adi: obuna va
/// kitob to'lovlari, haqiqiy to'langan summa, `FAILED`/`REFUNDED`); "Joriy
/// obuna" kartasi — `GET /subscriptions/me` (+ `/subscriptions/plans` nom
/// uchun). Sovg'a/sovrin obunalari to'lov emas — tarixda yo'q (server o'zi
/// chiqarmaydi).
class PurchaseHistoryLoader {
  PurchaseHistoryLoader._();

  static const String _cacheKey = 'v2_payment_history';

  /// Ro'yxat sahifasi hajmi va yuklanadigan sahifalar chegarasi.
  static const int _pageSize = 50;
  static const int _maxPages = 10;

  static PurchaseHistory? readCache() =>
      PurchaseHistory.tryFromJson(sl<BlocCache>().read(_cacheKey));

  /// Muvaffaqiyatsiz bo'lsa `null` (sahifa keshdagi holatni saqlaydi).
  static Future<PurchaseHistory?> load({
    required String lang,
    bool forceRefresh = false,
  }) async {
    if (forceRefresh) {
      await sl<HttpCache>().invalidatePrefixes(CachePolicy.subscriptionPaths);
    }

    final paymentsFuture = _loadPayments(lang);
    final subsFuture = sl<GetMySubscriptionUseCase>()();
    final plansFuture = sl<GetPlansUseCase>()();
    final records = await paymentsFuture;
    final subsRes = await subsFuture;
    final plansRes = await plansFuture;

    final subs = subsRes.fold((_) => null, (l) => l);
    if (records == null || subs == null) return null;
    // Tariflar faqat "Joriy obuna" nomi uchun — yuklanmasa ham tarix bor.
    final plans = plansRes.fold(
      (_) => const <SubscriptionPlanModel>[],
      (l) => l,
    );
    final plansById = {for (final p in plans) p.id: p};

    final active = effectiveActiveSubscription(subs);
    final history = PurchaseHistory(
      records: records,
      current: active == null
          ? null
          : subscriptionRecord(active, plansById[active.planId]),
    );
    await sl<BlocCache>().write(_cacheKey, history.toJson());
    return history;
  }

  /// Barcha to'lovlar (eng yangisi birinchi). Xato → `null`.
  static Future<List<PurchaseRecord>?> _loadPayments(
    String lang, {
    String type = 'all',
  }) async {
    final out = <PurchaseRecord>[];
    for (var page = 1; page <= _maxPages; page++) {
      final res = await sl<GetMyPaymentsUseCase>()(
        type: type,
        page: page,
        limit: _pageSize,
      );
      final data = res.fold((_) => null, (d) => d);
      if (data == null) return page == 1 ? null : out;
      out.addAll(
        data.items
            .map((j) => PaymentModel.tryParse(j, lang)?.record)
            .whereType<PurchaseRecord>(),
      );
      if (!data.hasNextPage) break;
    }
    return out;
  }

  /// `GET /payments/:id` — chek tafsiloti (tranzaksiya raqami, davr, jami).
  static Future<PurchaseRecord?> loadReceipt(String paymentId, String lang) async {
    final res = await sl<GetPaymentUseCase>()(paymentId);
    final json = res.fold((_) => null, (j) => j);
    return json == null ? null : PaymentModel.tryParse(json, lang)?.record;
  }

  /// To'lovdan keyingi chek uchun: shu tarifning eng yangi to'langan obuna
  /// to'lovi (`GET /payments/me?type=subscription`). Topilmasa — `null`.
  static Future<PurchaseRecord?> latestSubscriptionPayment({
    required String lang,
    String? planId,
    DateTime? notBefore,
  }) async {
    final res = await sl<GetMyPaymentsUseCase>()(
      type: 'subscription',
      limit: 5,
    );
    final data = res.fold((_) => null, (d) => d);
    if (data == null) return null;
    for (final raw in data.items) {
      if (planId != null && raw['planId'] != null && raw['planId'] != planId) {
        continue;
      }
      final r = PaymentModel.tryParse(raw, lang)?.record;
      if (r == null || r.status != PurchaseStatus.paid) continue;
      // Ancha oldingi to'lov — bu to'lov emas.
      if (notBefore != null &&
          r.date != null &&
          r.date!.isBefore(notBefore.subtract(const Duration(minutes: 5)))) {
        continue;
      }
      return r;
    }
    return null;
  }

  /// Obuna yozuvidan (to'lov emas) yasalgan yozuv — "Joriy obuna" kartasi
  /// va to'lov topilmagandagi chek uchun.
  static PurchaseRecord subscriptionRecord(
    UserSubscriptionModel s,
    SubscriptionPlanModel? plan,
  ) {
    return PurchaseRecord(
      id: s.id,
      kind: PurchaseKind.subscription,
      amount: plan?.price,
      date: s.createdAt?.toLocal(),
      tier: tierOfSubscription(s, plan),
      periodDays:
          plan?.periodDays ??
          (s.planPeriodMonths != null
              ? PlanPeriod.ofMonths(s.planPeriodMonths!).days
              : 0),
      planName: plan?.name ?? s.planName,
      validFrom: s.startsAt?.toLocal(),
      validUntil: s.expiresAt?.toLocal(),
    );
  }
}
