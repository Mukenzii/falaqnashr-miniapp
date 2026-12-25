import 'dart:math' as math;

import 'package:cached_network_image/cached_network_image.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../features/subscriptions/data/models/subscription_plan_model.dart';
import '../../features/subscriptions/domain/usecases/subscriptions_usecases.dart';
import '../../injection_container.dart';
import '../localization/locale_keys.g.dart';
import '../network/app_image_cache.dart';
import '../router/app_routes.dart';
import '../services/review_mode_service.dart';
import '../theme/app_palette.dart';
import '../theme/app_tokens.dart';
import '../ui/app_icon.dart';
import '../ui/app_surfaces.dart';

/// Narxni "30000" -> "30 000" ko'rinishida formatlaydi.
String formatSom(int price) => price.toString().replaceAllMapped(
  RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
  (m) => '${m[1]} ',
);

/// Tarif muddati oylarda (30 kun = 1 oy; 365 → 12).
int planMonths(SubscriptionPlanModel p) =>
    math.max(1, (p.periodDays / 30).round());

/// Tarif audiokitoblarni qamraydimi (Gold). Backend `tier` bermaydi —
/// `formats` dan aniqlanadi (docs/v2/BACKEND_API.md §3.30).
bool planCoversAudio(SubscriptionPlanModel p) => p.formats.contains('AUDIO');

/// 1 oylik tarif narxi ([audio] — Gold, aks holda Silver). Topilmasa null.
int? monthlyPlanPrice(
  List<SubscriptionPlanModel> plans, {
  required bool audio,
}) {
  int? best;
  for (final p in plans) {
    if (p.price <= 0 || planMonths(p) != 1) continue;
    if (planCoversAudio(p) != audio) continue;
    // Silver: faqat e-kitob formatli (formats bo'sh bo'lsa — aniqlab bo'lmaydi).
    if (!audio && !p.formats.contains('EBOOK')) continue;
    if (best == null || p.price < best) best = p.price;
  }
  return best;
}

/// Qaysi holatda ochilgani (V2Premium: ikki variant).
enum PremiumSheetKind {
  /// Obunasiz foydalanuvchi obunadagi kitobni bosdi — "Bu kitob obunada".
  subscription,

  /// Silver foydalanuvchi audiokitobni bosdi — "Tinglash uchun Gold kerak".
  gold,
}

/// V2Premium taklif varag'i. Narxlar faqat backenddan
/// (`GET /subscriptions/plans`); topilmasa narx qatori ko'rsatilmaydi.
///
/// [bookTitle]/[coverUrl] — bosilgan kitob; [detail] — gold variantida
/// sarlavhadan keyingi izoh (masalan davomiylik: "1 soat 49 daq").
Future<void> showPremiumSheet(
  BuildContext context, {
  PremiumSheetKind kind = PremiumSheetKind.subscription,
  String? bookTitle,
  String? coverUrl,
  String? detail,
}) {
  if (sl<ReviewModeService>().isPaymentHidden) return Future.value();
  return showAppSheet<void>(
    context,
    builder: (ctx) => _PremiumSheetBody(
      kind: kind,
      bookTitle: bookTitle,
      coverUrl: coverUrl,
      detail: detail,
    ),
  );
}

class _PremiumSheetBody extends StatefulWidget {
  const _PremiumSheetBody({
    required this.kind,
    this.bookTitle,
    this.coverUrl,
    this.detail,
  });

  final PremiumSheetKind kind;
  final String? bookTitle;
  final String? coverUrl;
  final String? detail;

  @override
  State<_PremiumSheetBody> createState() => _PremiumSheetBodyState();
}

class _PremiumSheetBodyState extends State<_PremiumSheetBody> {
  List<SubscriptionPlanModel> _plans = const [];

  @override
  void initState() {
    super.initState();
    _loadPlans();
  }

  Future<void> _loadPlans() async {
    final res = await sl<GetPlansUseCase>()();
    if (!mounted) return;
    res.fold((_) {}, (plans) => setState(() => _plans = plans));
  }

  bool get _gold => widget.kind == PremiumSheetKind.gold;

  /// (narx qatori matni, nishon) yoki null — backend ma'lumoti yetmasa.
  (String, String?)? _priceLine() {
    if (_plans.isEmpty) return null;
    if (_gold) {
      final gold = monthlyPlanPrice(_plans, audio: true);
      final silver = monthlyPlanPrice(_plans, audio: false);
      if (gold == null || silver == null || gold <= silver) return null;
      return (
        LocaleKeys.v2home_premium_gold_diff.tr(
          args: [formatSom(gold - silver)],
        ),
        LocaleKeys.v2home_premium_badge_gold.tr(),
      );
    }
    // Eng arzon oylik narx (odatda yillik tarif) — "… oyiga ≈ N so'm dan".
    SubscriptionPlanModel? best;
    double? bestPerMonth;
    int? maxDiscount;
    for (final p in _plans) {
      if (p.price <= 0) continue;
      final perMonth = p.price / planMonths(p);
      if (bestPerMonth == null || perMonth < bestPerMonth) {
        bestPerMonth = perMonth;
        best = p;
      }
      final d = p.discountPercent;
      if (d != null && d > 0 && (maxDiscount == null || d > maxDiscount)) {
        maxDiscount = d;
      }
    }
    if (best == null || bestPerMonth == null) return null;
    final months = planMonths(best);
    final period = months % 12 == 0
        ? (months == 12
              ? LocaleKeys.v2home_period_year.tr()
              : LocaleKeys.v2home_period_years.tr(args: ['${months ~/ 12}']))
        : LocaleKeys.v2home_period_months.tr(args: ['$months']);
    return (
      LocaleKeys.v2home_premium_price_from.tr(
        namedArgs: {'period': period, 'price': formatSom(bestPerMonth.round())},
      ),
      maxDiscount == null
          ? null
          : LocaleKeys.v2home_premium_save_upto.tr(args: ['$maxDiscount']),
    );
  }

  void _openPlans() {
    // Router'ni pop'dan oldin ushlaymiz — pop'dan keyin context yaroqsiz.
    final router = GoRouter.of(context);
    Navigator.of(context).pop();
    router.push(AppRoutes.subscription);
  }

  TextStyle _t(double size, double lh, FontWeight w, Color color) => TextStyle(
    fontFamily: 'Inter',
    fontSize: size,
    height: lh / size,
    fontWeight: w,
    color: color,
    leadingDistribution: TextLeadingDistribution.even,
  );

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final title = widget.bookTitle?.trim() ?? '';
    final hasTitle = title.isNotEmpty;

    final badge = _gold
        ? LocaleKeys.v2home_premium_badge_gold.tr()
        : LocaleKeys.v2home_in_subscription.tr();
    final heading = _gold
        ? LocaleKeys.v2home_premium_title_gold.tr()
        : LocaleKeys.v2home_premium_title_sub.tr();
    final sub = _gold
        ? (hasTitle
              ? (widget.detail == null ? title : '$title — ${widget.detail}')
              : LocaleKeys.v2home_premium_sub_generic.tr())
        : (hasTitle
              ? LocaleKeys.v2home_premium_sub_book.tr(args: [title])
              : LocaleKeys.v2home_premium_sub_generic.tr());
    final perks = _gold
        ? [
            LocaleKeys.v2home_premium_perk_audiobooks.tr(),
            LocaleKeys.v2home_premium_perk_chapters_offline.tr(),
            LocaleKeys.v2home_premium_perk_ebooks_too.tr(),
          ]
        : [
            LocaleKeys.v2home_premium_perk_ebooks.tr(),
            LocaleKeys.v2home_premium_perk_offline.tr(),
            LocaleKeys.v2home_premium_perk_early.tr(),
          ];
    final price = _priceLine();

    return SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              _SheetCover(url: widget.coverUrl),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: c.accentSoft,
                        borderRadius: BorderRadius.circular(AppRadius.pill),
                      ),
                      child: Text(
                        badge,
                        style: _t(12, 15, FontWeight.w800, c.accentStrong),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(heading, style: _t(20, 26, FontWeight.w800, c.ink)),
                    const SizedBox(height: 4),
                    Text(
                      sub,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: _t(14, 20, FontWeight.w400, c.inkSoft),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          for (var i = 0; i < perks.length; i++) ...[
            if (i > 0) const SizedBox(height: 10),
            Row(
              children: [
                Container(
                  width: 24,
                  height: 24,
                  decoration: BoxDecoration(
                    color: c.primarySoft,
                    shape: BoxShape.circle,
                  ),
                  alignment: Alignment.center,
                  child: AppIcon(
                    AppIcons.check,
                    size: 14,
                    strokeWidth: 3,
                    color: c.primary,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    perks[i],
                    style: _t(15, 21, FontWeight.w400, c.ink),
                  ),
                ),
              ],
            ),
          ],
          AnimatedSize(
            duration: AppMotion.base,
            alignment: Alignment.topCenter,
            child: price == null
                ? const SizedBox(width: double.infinity)
                : Padding(
                    padding: const EdgeInsets.only(top: 16),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 12,
                      ),
                      decoration: BoxDecoration(
                        color: c.surfaceSunken,
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              price.$1,
                              style: _t(14, 20, FontWeight.w400, c.ink),
                            ),
                          ),
                          if (price.$2 != null) ...[
                            const SizedBox(width: 10),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 2,
                              ),
                              decoration: BoxDecoration(
                                color: c.save,
                                borderRadius: BorderRadius.circular(
                                  AppRadius.xs,
                                ),
                              ),
                              child: Text(
                                price.$2!,
                                style: _t(
                                  12,
                                  15,
                                  FontWeight.w700,
                                  Colors.white,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
          ),
          const SizedBox(height: 16),
          _SheetButton(
            label: _gold
                ? LocaleKeys.v2home_premium_cta_gold.tr()
                : LocaleKeys.v2home_premium_cta_plans.tr(),
            onTap: _openPlans,
            minHeight: 56,
            background: c.primaryStrong,
            style: _t(17, 21, FontWeight.w700, c.onPrimary),
          ),
          const SizedBox(height: 8),
          _SheetButton(
            label: LocaleKeys.v2home_premium_later.tr(),
            onTap: () => Navigator.of(context).pop(),
            minHeight: 44,
            background: Colors.transparent,
            style: _t(15, 18, FontWeight.w600, c.inkSoft),
          ),
        ],
      ),
    );
  }
}

/// 64x96 muqova + pastki o'ng burchakda ilova belgisi (32px doira).
class _SheetCover extends StatelessWidget {
  const _SheetCover({this.url});

  final String? url;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final src = url?.trim() ?? '';
    final Widget image;
    if (src.startsWith('http')) {
      image = CachedNetworkImage(
        imageUrl: src,
        cacheManager: AppImageCache.instance,
        fit: BoxFit.cover,
        width: 64,
        height: 96,
        memCacheWidth: (64 * MediaQuery.devicePixelRatioOf(context)).round(),
        placeholder: (_, _) => ColoredBox(color: c.surfaceSunken),
        errorWidget: (_, _, _) => ColoredBox(color: c.surfaceSunken),
      );
    } else if (src.isNotEmpty) {
      image = Image.asset(src, fit: BoxFit.cover, width: 64, height: 96);
    } else {
      // Kitobsiz chaqirilganda — ilova belgisi (yong'oq).
      return ClipRRect(
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: Image.asset(
          'assets/images/premium_sheet.png',
          width: 64,
          height: 64,
          fit: BoxFit.cover,
        ),
      );
    }
    return Stack(
      clipBehavior: Clip.none,
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: SizedBox(width: 64, height: 96, child: image),
        ),
        Positioned(
          right: -8,
          bottom: -8,
          child: Container(
            width: 32,
            height: 32,
            decoration: BoxDecoration(color: c.surface, shape: BoxShape.circle),
            alignment: Alignment.center,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: Image.asset(
                'assets/images/premium_sheet.png',
                width: 26,
                height: 26,
                fit: BoxFit.cover,
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _SheetButton extends StatelessWidget {
  const _SheetButton({
    required this.label,
    required this.onTap,
    required this.minHeight,
    required this.background,
    required this.style,
  });

  final String label;
  final VoidCallback onTap;
  final double minHeight;
  final Color background;
  final TextStyle style;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      child: Material(
        color: background,
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: minHeight),
            child: Center(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: style,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
