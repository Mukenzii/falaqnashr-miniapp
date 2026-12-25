import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../core/utils/localized_text.dart';
import '../../../../injection_container.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../subscriptions/domain/subscription_catalog.dart';
import '../../../subscriptions/presentation/widgets/premium_icon.dart';
import '../v2_icons.dart';
import 'v2_kit.dart';

typedef BookTap = void Function(CatalogBookModel book);

/// Gorizontal kitob qatori: sarlavha + "Barchasi" + kartalar.
/// Balandlik tizim shrift koeffitsientiga qarab hisoblanadi (matn qirqilmasin).
class _Shelf extends StatelessWidget {
  const _Shelf({
    required this.title,
    required this.onSeeAll,
    required this.books,
    required this.itemWidth,
    required this.height,
    required this.itemBuilder,
  });

  final String title;
  final VoidCallback? onSeeAll;
  final List<CatalogBookModel> books;
  final double itemWidth;
  final double height;
  final Widget Function(BuildContext, CatalogBookModel) itemBuilder;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        V2SectionHeader(title: title, onSeeAll: onSeeAll),
        // gap 12 + margin-top -6.
        const SizedBox(height: 6),
        SizedBox(
          height: height,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 20),
            itemCount: books.length,
            separatorBuilder: (_, _) => const SizedBox(width: 14),
            itemBuilder: (context, i) => SizedBox(
              width: itemWidth,
              child: itemBuilder(context, books[i]),
            ),
          ),
        ),
      ],
    );
  }
}

double _scaled(BuildContext context, double px) =>
    MediaQuery.textScalerOf(context).scale(px);

// ── "Yangi" ─────────────────────────────────────────────────────────────────

class NewBooksShelf extends StatelessWidget {
  const NewBooksShelf({
    super.key,
    required this.books,
    required this.onTap,
    this.onSeeAll,
  });

  final List<CatalogBookModel> books;
  final BookTap onTap;
  final VoidCallback? onSeeAll;

  @override
  Widget build(BuildContext context) {
    final lang = apiLangFromLocale(context.locale);
    final c = context.c;
    // muqova 174 + 6 + 2×18 + 6 + 16
    final h = 174 + 12 + _scaled(context, 18) * 2 + _scaled(context, 16) + 2;
    return _Shelf(
      title: LocaleKeys.v2home_new_title.tr(),
      onSeeAll: onSeeAll,
      books: books,
      itemWidth: 116,
      height: h,
      itemBuilder: (context, b) => GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => onTap(b),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: 116,
              height: 174,
              child: Stack(
                children: [
                  V2Cover(url: b.coverUrl, width: 116, height: 174),
                  if (b.hasAudio)
                    const Positioned(
                      left: 8,
                      bottom: 8,
                      child: V2CoverAudioBadge(),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 6),
            Text(
              b.title.localize(lang),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: v2Text(14, 18, weight: FontWeight.w600, color: c.ink),
            ),
            const SizedBox(height: 6),
            Text(
              b.authorNames(lang),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: v2Text(12, 16, color: c.inkSoft),
            ),
          ],
        ),
      ),
    );
  }
}

// ── "Tavsiya etilgan" ───────────────────────────────────────────────────────

class FeaturedShelf extends StatelessWidget {
  const FeaturedShelf({
    super.key,
    required this.books,
    required this.onTap,
    this.onSeeAll,
  });

  final List<CatalogBookModel> books;
  final BookTap onTap;
  final VoidCallback? onSeeAll;

  @override
  Widget build(BuildContext context) {
    final lang = apiLangFromLocale(context.locale);
    final c = context.c;
    // muqova 225 + 6 + 2×20 + 6 + 18
    final h = 225 + 12 + _scaled(context, 20) * 2 + _scaled(context, 18) + 2;
    return _Shelf(
      title: LocaleKeys.v2home_recommended_title.tr(),
      onSeeAll: onSeeAll,
      books: books,
      itemWidth: 150,
      height: h,
      itemBuilder: (context, b) => GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => onTap(b),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: 150,
              height: 225,
              child: Stack(
                children: [
                  V2Cover(url: b.coverUrl, width: 150, height: 225),
                  // Reader App rejimida (iOS review / US) "Obunada" nishoni
                  // ko'rsatilmaydi — book_details va narx yorlig'i bilan bir xil.
                  if (b.isSubscription &&
                      !sl<ReviewModeService>().isPaymentHidden)
                    const Positioned(
                      left: 8,
                      top: 8,
                      child: SubscriptionCoverBadge(),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 6),
            Text(
              b.title.localize(lang),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: v2Text(15, 20, weight: FontWeight.w600, color: c.ink),
            ),
            if (b.avgRating > 0) ...[
              const SizedBox(height: 6),
              V2Rating(rating: b.avgRating),
            ],
          ],
        ),
      ),
    );
  }
}

/// Muqova ustidagi "Obunada" nishoni (rgba(15,17,21,.66), premium belgisi).
class SubscriptionCoverBadge extends StatelessWidget {
  const SubscriptionCoverBadge({super.key});

  @override
  Widget build(BuildContext context) {
    // `const` joylashuvda turadi — til almashganda qayta qurilishi uchun
    // lokalga bog'lanadi (aks holda "Obunada" eski tilda qolardi).
    context.locale;
    return Container(
      padding: const EdgeInsets.fromLTRB(4, 3, 8, 3),
      decoration: BoxDecoration(
        color: V2Literal.coverBadgeStrong,
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          SvgPicture.asset(
            'assets/icons/premium.svg',
            width: 18,
            height: 16,
            fit: BoxFit.contain,
          ),
          const SizedBox(width: 4),
          Text(
            LocaleKeys.v2home_in_subscription.tr(),
            style: v2Text(
              12,
              v2Normal(12),
              weight: FontWeight.w600,
              color: Colors.white,
            ),
          ),
        ],
      ),
    );
  }
}

// ── Audio: "Yangi audiokitoblar" ────────────────────────────────────────────

class NewAudioShelf extends StatelessWidget {
  const NewAudioShelf({
    super.key,
    required this.books,
    required this.onTap,
    required this.onPlay,
    this.onSeeAll,
  });

  final List<CatalogBookModel> books;
  final BookTap onTap;
  final BookTap onPlay;
  final VoidCallback? onSeeAll;

  @override
  Widget build(BuildContext context) {
    final lang = apiLangFromLocale(context.locale);
    final c = context.c;
    // muqova 204 + 6 + 2×18 + 6 + 16
    final h = 204 + 12 + _scaled(context, 18) * 2 + _scaled(context, 16) + 2;
    return _Shelf(
      title: LocaleKeys.v2home_new_audio_title.tr(),
      onSeeAll: onSeeAll,
      books: books,
      itemWidth: 136,
      height: h,
      itemBuilder: (context, b) {
        final seconds = audioSecondsOf(b);
        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () => onTap(b),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 136,
                height: 204,
                child: Stack(
                  children: [
                    V2Cover(url: b.coverUrl, width: 136, height: 204),
                    Positioned(
                      right: 8,
                      bottom: 8,
                      child: V2RoundButton(
                        icon: HomeIcons.playAlt,
                        tooltip: LocaleKeys.v2home_listen_a11y.tr(),
                        size: 40,
                        iconSize: 18,
                        background: Colors.white,
                        foreground: V2Literal.heroIcon,
                        shadow: const [
                          BoxShadow(
                            color: Color(0x400F1115),
                            blurRadius: 12,
                            offset: Offset(0, 4),
                          ),
                        ],
                        onTap: () => onPlay(b),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 6),
              Text(
                b.title.localize(lang),
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: v2Text(14, 18, weight: FontWeight.w600, color: c.ink),
              ),
              if (seconds != null) ...[
                const SizedBox(height: 6),
                Row(
                  children: [
                    AppIcon(HomeIcons.clock, size: 13, color: c.inkSoft),
                    const SizedBox(width: 4),
                    Flexible(
                      child: Text(
                        formatListenDuration(seconds),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: v2Text(12, 16, color: c.inkSoft),
                      ),
                    ),
                  ],
                ),
              ],
            ],
          ),
        );
      },
    );
  }
}

// ── Gold upsell ─────────────────────────────────────────────────────────────

/// "Gold obunaga o'ting" kartasi (accentSoft, r24). Narx — backend tarifidan;
/// topilmasa narxsiz matn.
class GoldUpsellCard extends StatelessWidget {
  const GoldUpsellCard({
    super.key,
    required this.monthlyPrice,
    required this.onTap,
  });

  final int? monthlyPrice;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final sub = monthlyPrice == null
        ? LocaleKeys.v2home_gold_sub.tr()
        : LocaleKeys.v2home_gold_sub_price.tr(
            args: [_thousands(monthlyPrice!)],
          );
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: Material(
        color: c.accentSoft,
        borderRadius: BorderRadius.circular(AppRadius.xl),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                PremiumIcon(tier: SubTier.gold, width: 60, height: 52),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        LocaleKeys.v2home_gold_title.tr(),
                        style: v2Text(
                          17,
                          22,
                          weight: FontWeight.w700,
                          color: c.ink,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(sub, style: v2Text(13, 18, color: c.inkSoft)),
                    ],
                  ),
                ),
                const SizedBox(width: 14),
                V2PillButton(
                  label: LocaleKeys.v2home_gold_cta.tr(),
                  onTap: onTap,
                  background: c.primaryStrong,
                  foreground: c.onPrimary,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  static String _thousands(int v) => v.toString().replaceAllMapped(
    RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
    (m) => '${m[1]} ',
  );
}
