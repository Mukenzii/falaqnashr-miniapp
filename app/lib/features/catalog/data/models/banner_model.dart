import 'package:equatable/equatable.dart';
import '../../../../core/utils/localized_text.dart';

/// Promo banner shown on the home carousel (MOBILE_FLUTTER doc §5 "Main").
/// `targetType` drives the "Explore" navigation: v1 `BOOK | COLLECTION | URL`
/// + v2 (`content.md` §5) `PLAN | SUBSCRIPTION_PAGE | REWARDS | LEADERBOARD |
/// BOOK_LISTEN`. Noma'lum qiymat — banner bosilmaydi (oldinga moslik).
class BannerTargetType {
  BannerTargetType._();
  static const String book = 'BOOK';
  static const String collection = 'COLLECTION';
  static const String url = 'URL';
  static const String plan = 'PLAN';
  static const String subscriptionPage = 'SUBSCRIPTION_PAGE';
  static const String rewards = 'REWARDS';
  static const String leaderboard = 'LEADERBOARD';

  /// BOOK banneri, lekin CTA to'g'ridan-to'g'ri tinglashga (`targetBookId`).
  static const String bookListen = 'BOOK_LISTEN';
}

class BannerModel extends Equatable {
  final String id;
  final LocalizedText title;
  final LocalizedText? subtitle;
  final String? imageUrl;
  final String targetType;
  final String? targetBookId;
  final String? targetCollectionId;
  final String? targetUrl;
  final int sortOrder;

  // ── v2 meta (`GET /banners`, content.md §5) — hammasi ixtiyoriy.
  /// `IMAGE | BOOK_COVER | PLAN_PROMO`.
  final String? variant;

  /// Overline (katta harf). Bo'lmasa [subtitle] overline sifatida.
  final LocalizedText? eyebrow;
  final LocalizedText? ctaLabel;

  /// `#RRGGBB` yoki `null`.
  final String? backgroundColor;
  final String? targetPlanId;

  const BannerModel({
    required this.id,
    required this.title,
    this.subtitle,
    this.imageUrl,
    this.targetType = BannerTargetType.book,
    this.targetBookId,
    this.targetCollectionId,
    this.targetUrl,
    this.sortOrder = 0,
    this.variant,
    this.eyebrow,
    this.ctaLabel,
    this.backgroundColor,
    this.targetPlanId,
  });

  /// Kitobga bog'langan banner (muqova va CTA kitobning o'zidan).
  bool get isBookTarget =>
      (targetType == BannerTargetType.book ||
          targetType == BannerTargetType.bookListen) &&
      (targetBookId?.isNotEmpty ?? false);

  factory BannerModel.fromJson(Map<String, dynamic> json) {
    LocalizedText? text(dynamic raw) {
      if (raw == null) return null;
      final t = LocalizedText.fromJson(raw);
      return t.isEmpty ? null : t;
    }

    return BannerModel(
      id: json['id'] as String? ?? '',
      title: LocalizedText.fromJson(json['title']),
      subtitle: text(json['subtitle']),
      imageUrl: json['imageUrl'] as String?,
      targetType: json['targetType'] as String? ?? BannerTargetType.book,
      targetBookId: json['targetBookId'] as String?,
      targetCollectionId: json['targetCollectionId'] as String?,
      targetUrl: json['targetUrl'] as String?,
      sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
      variant: json['variant'] as String?,
      eyebrow: text(json['eyebrow']),
      ctaLabel: text(json['ctaLabel']),
      backgroundColor: json['backgroundColor'] as String?,
      targetPlanId: json['targetPlanId'] as String?,
    );
  }

  @override
  List<Object?> get props => [
        id,
        title,
        subtitle,
        imageUrl,
        targetType,
        targetBookId,
        targetCollectionId,
        targetUrl,
        sortOrder,
        variant,
        eyebrow,
        ctaLabel,
        backgroundColor,
        targetPlanId,
      ];
}
