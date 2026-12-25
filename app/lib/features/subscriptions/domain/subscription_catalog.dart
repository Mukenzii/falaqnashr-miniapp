import '../../../core/utils/localized_text.dart';
import '../data/models/subscription_plan_model.dart';
import '../data/models/user_subscription_model.dart';

/// v2 tarif darajasi. Manba — backend `tier` (BACKEND_API §3.30); admin uni
/// to'ldirmagan tarifda `formats` dan: AUDIO bor → Gold, faqat EBOOK → Silver.
enum SubTier { silver, gold }

/// Backend `tier` kodi (`SILVER` / `GOLD`) → [SubTier].
SubTier? tierFromCode(String? code) => switch (code?.trim().toUpperCase()) {
  'GOLD' => SubTier.gold,
  'SILVER' => SubTier.silver,
  _ => null,
};

SubTier? tierFromFormats(List<String> formats) {
  if (formats.contains('AUDIO')) return SubTier.gold;
  if (formats.contains('EBOOK')) return SubTier.silver;
  return null;
}

/// Tarif darajasi: backend `tier`, bo'lmasa `formats`, bo'lmasa (eski
/// backend) nomidan.
SubTier? tierOfPlan(SubscriptionPlanModel plan) {
  final byCode = tierFromCode(plan.tier);
  if (byCode != null) return byCode;
  final byFormats = tierFromFormats(plan.formats);
  if (byFormats != null) return byFormats;
  final name = '${plan.name.localize('uz')} ${plan.name.localize('en')}'
      .toLowerCase();
  if (name.contains('gold')) return SubTier.gold;
  if (name.contains('silver')) return SubTier.silver;
  return null;
}

/// Obuna darajasi: embed `plan.tier` → katalogdagi tarif → `formats`.
SubTier? tierOfSubscription(
  UserSubscriptionModel sub, [
  SubscriptionPlanModel? plan,
]) =>
    tierFromCode(sub.planTier) ??
    (plan != null ? tierOfPlan(plan) : null) ??
    tierFromFormats(sub.formats);

/// Tarif muddati. `periodDays` oyga yaqin bo'lsa (30 / 90 / 365) — oylarda
/// ([months] > 0), aks holda kunlarda ([months] == 0).
class PlanPeriod implements Comparable<PlanPeriod> {
  const PlanPeriod._(this.days, this.months);

  /// Tarif muddati: backend `periodMonths` bo'lsa — o'sha, aks holda
  /// `periodDays` dan.
  factory PlanPeriod.ofPlan(SubscriptionPlanModel plan) {
    final m = plan.periodMonths;
    if (m != null && m > 0) return PlanPeriod._(plan.periodDays, m);
    return PlanPeriod.fromDays(plan.periodDays);
  }

  /// Oylarda berilgan muddat (masalan obuna embed'idagi `periodMonths`).
  factory PlanPeriod.ofMonths(int months) => months > 0
      ? PlanPeriod._((months * _avgMonth).round(), months)
      : const PlanPeriod._(0, 0);

  factory PlanPeriod.fromDays(int days) {
    if (days <= 0) return const PlanPeriod._(0, 0);
    final m = (days / _avgMonth).round();
    final fits = m > 0 && (days - m * _avgMonth).abs() <= 3 + m * 0.25;
    return PlanPeriod._(days, fits ? m : 0);
  }

  static const double _avgMonth = 30.4375;

  final int days;

  /// 0 — oyga to'g'ri kelmaydi (kunlarda ko'rsatiladi).
  final int months;

  bool get isMonthly => months == 1;
  bool get isYearly => months > 0 && months % 12 == 0;

  /// Tartiblash uchun taxminiy kunlar.
  double get _approxDays => months > 0 ? months * _avgMonth : days.toDouble();

  @override
  int compareTo(PlanPeriod other) => _approxDays.compareTo(other._approxDays);

  @override
  bool operator ==(Object other) =>
      other is PlanPeriod &&
      (months > 0 ? other.months == months : other.days == days);

  @override
  int get hashCode => months > 0 ? months.hashCode : (-days).hashCode;
}

/// Ekranda ko'rsatiladigan tarif: backend tarifi + hisoblangan maydonlar.
class PlanOffer {
  const PlanOffer({
    required this.plan,
    required this.tier,
    required this.period,
    this.oldPrice,
    this.discountPercent,
    this.perMonth,
  });

  final SubscriptionPlanModel plan;
  final SubTier? tier;
  final PlanPeriod period;

  /// Chizilgan eski narx: backenddan, bo'lmasa oylik tarif × oylar.
  final int? oldPrice;

  /// "% tejang": backenddan, bo'lmasa eski narxdan hisoblanadi.
  final int? discountPercent;

  /// "≈ … so'm / oy" — faqat 1 oydan uzun tariflarda.
  final int? perMonth;

  String get id => plan.id;
  int get price => plan.price;

  /// Tarif qamraydigan formatlar (bo'sh bo'lsa darajadan).
  bool get hasEbook =>
      plan.formats.contains('EBOOK') || (plan.formats.isEmpty && tier != null);
  bool get hasAudio =>
      plan.formats.contains('AUDIO') ||
      (plan.formats.isEmpty && tier == SubTier.gold);
}

/// "Eng foydali" / "Tavsiya" nishoni.
enum PlanBadge { best, recommended }

/// Kartadagi nishon: tur + backend matni (`badge`, ko'p tilli). Matn bo'lmasa
/// UI [kind] bo'yicha lokal tarjimani ko'rsatadi.
typedef PlanBadgeInfo = ({PlanBadge kind, LocalizedText? text});

/// Backend qaytargan barcha tariflar, muddat tablari bo'yicha guruhlangan.
/// Hech bir narx ilovada yozilmaydi (Q11) — hammasi `GET /subscriptions/plans`.
class PlanCatalog {
  PlanCatalog._(this.offers, this.periods, this._backendBadges);

  /// Admin v2 maydonlarini to'ldirgan (`badge`/`isRecommended`/`tier`…) —
  /// nishonlar faqat backenddan; aks holda dizayn qoidasi bo'yicha hisoblanadi.
  final bool _backendBadges;

  factory PlanCatalog.from(List<SubscriptionPlanModel> plans) {
    final valid = plans.where((p) => p.id.isNotEmpty).toList();
    final tiers = {for (final p in valid) p.id: tierOfPlan(p)};
    final periodsById = {for (final p in valid) p.id: PlanPeriod.ofPlan(p)};

    // Har daraja uchun oylik tarif narxi — uzun muddatli tarifning
    // tejamini hisoblash uchun (backend eski narx bermasa).
    final monthly = <SubTier, int>{};
    for (final p in valid) {
      final t = tiers[p.id];
      if (t != null && periodsById[p.id]!.isMonthly && p.price > 0) {
        monthly[t] = p.price;
      }
    }

    final offers = <PlanOffer>[];
    for (final p in valid) {
      final tier = tiers[p.id];
      final period = periodsById[p.id]!;
      final months = period.months;

      int? oldPrice = (p.oldPrice != null && p.oldPrice! > p.price)
          ? p.oldPrice
          : null;
      if (oldPrice == null && tier != null && months > 1) {
        final ref = monthly[tier];
        if (ref != null && ref * months > p.price) oldPrice = ref * months;
      }

      int? discount = (p.discountPercent != null && p.discountPercent! > 0)
          ? p.discountPercent
          : null;
      if (discount == null && oldPrice != null && oldPrice > 0) {
        final d = ((oldPrice - p.price) * 100 / oldPrice).round();
        if (d > 0) discount = d;
      }

      offers.add(
        PlanOffer(
          plan: p,
          tier: tier,
          period: period,
          oldPrice: oldPrice,
          discountPercent: discount,
          perMonth: months > 1 ? (p.price / months).round() : null,
        ),
      );
    }

    // Silver → Gold → noma'lum, so'ng admin tartibi (`sortOrder`), narx.
    int tierRank(SubTier? t) => t == null ? 2 : t.index;
    offers.sort((a, b) {
      final byTier = tierRank(a.tier).compareTo(tierRank(b.tier));
      if (byTier != 0) return byTier;
      final sa = a.plan.sortOrder, sb = b.plan.sortOrder;
      if (sa != null && sb != null && sa != sb) return sa.compareTo(sb);
      return a.price.compareTo(b.price);
    });

    final periods = <PlanPeriod>[];
    for (final o in offers) {
      if (!periods.contains(o.period)) periods.add(o.period);
    }
    periods.sort();
    return PlanCatalog._(offers, periods, valid.any((p) => p.hasV2Fields));
  }

  final List<PlanOffer> offers;

  /// Muddat tablari (o'sish tartibida). Tarifi yo'q muddat — tab ham yo'q.
  final List<PlanPeriod> periods;

  bool get isEmpty => offers.isEmpty;

  bool get hasBothTiers =>
      offers.any((o) => o.tier == SubTier.silver) &&
      offers.any((o) => o.tier == SubTier.gold);

  List<PlanOffer> offersFor(PlanPeriod period) =>
      offers.where((o) => o.period == period).toList();

  /// Muddat tabidagi "22% gacha" — shu muddatdagi eng katta chegirma.
  int? maxDiscountFor(PlanPeriod period) {
    int? best;
    for (final o in offersFor(period)) {
      final d = o.discountPercent;
      if (d != null && (best == null || d > best)) best = d;
    }
    return best;
  }

  PlanOffer? byId(String? id) {
    if (id == null) return null;
    for (final o in offers) {
      if (o.id == id) return o;
    }
    return null;
  }

  /// Kartadagi nishon. Backend v2 maydonlarini bersa — faqat o'shandan
  /// (`badge` matni; matnsiz `isRecommended` → "Tavsiya"). Aks holda dizayn
  /// qoidasi: Gold'ning eng uzun muddatida "Eng foydali", qolganida "Tavsiya".
  PlanBadgeInfo? badgeFor(PlanOffer offer) {
    if (_backendBadges) {
      final text = offer.plan.badge;
      if (text != null) {
        final best =
            offer.tier == SubTier.gold &&
            periods.isNotEmpty &&
            offer.period == periods.last;
        return (
          kind: best ? PlanBadge.best : PlanBadge.recommended,
          text: text,
        );
      }
      if (offer.plan.isRecommended) {
        return (kind: PlanBadge.recommended, text: null);
      }
      return null;
    }
    if (offer.tier != SubTier.gold || !hasBothTiers || periods.isEmpty) {
      return null;
    }
    return (
      kind: offer.period == periods.last
          ? PlanBadge.best
          : PlanBadge.recommended,
      text: null,
    );
  }
}

/// Bir nechta faol obuna bo'lsa (muddat ustma-ust qo'shilgan) — amaldagisi:
/// avval yuqori daraja (Gold faol bo'lsa — u, garchi Silver sovg'asi
/// kechroq tugasa ham: Silver xaridi bloklanadi, Gold "joriy" ko'rinadi),
/// so'ng eng oxirgi tugaydigani.
UserSubscriptionModel? effectiveActiveSubscription(
  List<UserSubscriptionModel> subs,
) {
  int rank(UserSubscriptionModel s) =>
      tierOfSubscription(s) == SubTier.gold ? 1 : 0;
  UserSubscriptionModel? best;
  for (final s in subs) {
    if (!s.isActive) continue;
    if (best == null) {
      best = s;
      continue;
    }
    if (rank(s) != rank(best)) {
      if (rank(s) > rank(best)) best = s;
      continue;
    }
    final a = best.expiresAt;
    final b = s.expiresAt;
    if (a == null) continue; // muddatsiz — eng uzuni
    if (b == null || b.isAfter(a)) best = s;
  }
  return best;
}
