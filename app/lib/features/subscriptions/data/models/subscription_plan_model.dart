import 'package:equatable/equatable.dart';
import '../../../../core/utils/localized_text.dart';

/// Format kodlarini normallashtiradi: `["audio","EBOOK", null]` → `[AUDIO, EBOOK]`
/// (takrorsiz, tartib saqlanadi). Noto'g'ri tur → bo'sh ro'yxat.
List<String> parseFormats(Object? raw) {
  if (raw is! List) return const [];
  final out = <String>[];
  for (final e in raw) {
    final f = e?.toString().trim().toUpperCase() ?? '';
    if (f.isNotEmpty && !out.contains(f)) out.add(f);
  }
  return out;
}

/// Tarif kartasidagi bitta afzallik: `{ title: {uz,..}, subtitle: {..} | null }`.
class PlanFeature extends Equatable {
  final LocalizedText title;
  final LocalizedText? subtitle;

  const PlanFeature({required this.title, this.subtitle});

  /// Sarlavhasi bo'sh element yaroqsiz → `null`.
  static PlanFeature? tryParse(Object? json) {
    if (json is! Map) return null;
    final title = LocalizedText.fromJson(json['title']);
    if (title.localize('uz').trim().isEmpty) return null;
    final sub = json['subtitle'] == null
        ? null
        : LocalizedText.fromJson(json['subtitle']);
    return PlanFeature(
      title: title,
      subtitle: sub == null || sub.localize('uz').trim().isEmpty ? null : sub,
    );
  }

  @override
  List<Object?> get props => [title, subtitle];
}

/// Obuna tarifi (MOBILE_FLUTTER doc §7 / BACKEND_API §3.30).
/// `GET /subscriptions/plans` → `[{ id, name, description, price, oldPrice,
/// discountPercent, periodDays, formats, features, iconUrl, tier,
/// periodMonths, badge, isRecommended, sortOrder }]`. v2 maydonlari (`tier`,
/// `periodMonths`, `badge`, `isRecommended`) admin to'ldirmagan tarifda `null`
/// / `false` keladi — ilova u holda `formats`/`periodDays` dan hisoblaydi.
class SubscriptionPlanModel extends Equatable {
  final String id;
  final LocalizedText name;
  final LocalizedText? description;
  final int price; // UZS, butun som
  final int? oldPrice; // Chizilgan eski narx (null bo'lsa ko'rsatilmaydi)
  final int?
  discountPercent; // Chegirma foizi (masalan 29, null bo'lsa yorliq ko'rsatilmaydi)
  final int periodDays;

  /// Tarif qamraydigan formatlar: `AUDIO` / `EBOOK` (eski backendda bo'sh).
  final List<String> formats;

  /// Karta afzalliklari (backend tartibida). Bo'sh → bo'lim ko'rsatilmaydi.
  final List<PlanFeature> features;

  /// Karta ikonkasi URL'i; `null` → statik ikonka.
  final String? iconUrl;

  /// v2: `SILVER` | `GOLD` (faqat ko'rinish uchun; kirish — `formats`).
  final String? tier;

  /// v2: muddat oyda (1 / 3 / 12). `null` → `periodDays` dan.
  final int? periodMonths;

  /// v2: nishon matni ("Eng foydali" / "Tavsiya", ko'p tilli).
  final LocalizedText? badge;

  /// v2: tariflar ro'yxatida ajratib ko'rsatiladimi.
  final bool isRecommended;

  /// Admin tartibi (`null` → ilova tartiblaydi).
  final int? sortOrder;

  const SubscriptionPlanModel({
    required this.id,
    required this.name,
    this.description,
    this.price = 0,
    this.oldPrice,
    this.discountPercent,
    this.periodDays = 0,
    this.formats = const [],
    this.features = const [],
    this.iconUrl,
    this.tier,
    this.periodMonths,
    this.badge,
    this.isRecommended = false,
    this.sortOrder,
  });

  /// Backend v2 maydonlaridan birontasini berganmi (admin to'ldirgan).
  bool get hasV2Fields =>
      tier != null || periodMonths != null || badge != null || isRecommended;

  factory SubscriptionPlanModel.fromJson(Map<String, dynamic> json) {
    return SubscriptionPlanModel(
      id: json['id'] as String? ?? '',
      name: LocalizedText.fromJson(json['name']),
      description: json['description'] == null
          ? null
          : LocalizedText.fromJson(json['description']),
      price: (json['price'] as num?)?.toInt() ?? 0,
      oldPrice: (json['oldPrice'] as num?)?.toInt(),
      discountPercent: (json['discountPercent'] as num?)?.toInt(),
      periodDays: (json['periodDays'] as num?)?.toInt() ?? 0,
      formats: parseFormats(json['formats']),
      features: json['features'] is List
          ? (json['features'] as List)
                .map(PlanFeature.tryParse)
                .whereType<PlanFeature>()
                .toList()
          : const [],
      iconUrl: _nonEmpty(json['iconUrl']),
      tier: _nonEmpty(json['tier'])?.toUpperCase(),
      periodMonths: (json['periodMonths'] as num?)?.toInt(),
      badge: _localizedOrNull(json['badge']),
      isRecommended: json['isRecommended'] == true,
      sortOrder: (json['sortOrder'] as num?)?.toInt(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'name': name.toJson(),
      'description': description?.toJson(),
      'price': price,
      if (oldPrice != null) 'oldPrice': oldPrice,
      if (discountPercent != null) 'discountPercent': discountPercent,
      'periodDays': periodDays,
      'formats': formats,
      'features': features
          .map(
            (f) => {
              'title': f.title.toJson(),
              if (f.subtitle != null) 'subtitle': f.subtitle!.toJson(),
            },
          )
          .toList(),
      if (iconUrl != null) 'iconUrl': iconUrl,
      if (tier != null) 'tier': tier,
      if (periodMonths != null) 'periodMonths': periodMonths,
      if (badge != null) 'badge': badge!.toJson(),
      'isRecommended': isRecommended,
      if (sortOrder != null) 'sortOrder': sortOrder,
    };
  }

  static LocalizedText? _localizedOrNull(Object? v) {
    if (v == null) return null;
    final t = LocalizedText.fromJson(v);
    return t.localize('uz').trim().isEmpty ? null : t;
  }

  static String? _nonEmpty(Object? v) {
    final s = v?.toString().trim();
    return s == null || s.isEmpty ? null : s;
  }

  @override
  List<Object?> get props => [
    id,
    name,
    description,
    price,
    oldPrice,
    discountPercent,
    periodDays,
    formats,
    features,
    iconUrl,
    tier,
    periodMonths,
    badge,
    isRecommended,
    sortOrder,
  ];
}
