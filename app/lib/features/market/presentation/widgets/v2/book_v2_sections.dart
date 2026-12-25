import 'dart:ui' as ui;

import 'package:cached_network_image/cached_network_image.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

import '../../../../../core/localization/locale_keys.g.dart';
import '../../../../../core/network/app_image_cache.dart';
import '../../../../../core/theme/app_palette.dart';
import '../../../../../core/theme/app_tokens.dart';
import '../../../../../core/ui/app_button.dart';
import '../../../../../core/ui/app_icon.dart';
import '../../../../catalog/data/models/review_model.dart';
import '../../../../gamification/presentation/widgets/gamification_atoms.dart';
import '../../v2_icons.dart';
import '../admin_reply_block.dart';
import 'book_v2_atoms.dart';

// V2BookEbook / V2BookAudio / V2BookDual / V2BookLocked bo'limlari.

/// Sahifa tepasidagi xiralashtirilgan muqova foni:
/// `height:460; blur(36px) saturate(1.2); scale(1.3); opacity:.45` +
/// `linear-gradient(180deg, transparent 30%, var(--bg) 100%)`.
class BookBackdrop extends StatelessWidget {
  const BookBackdrop({
    super.key,
    required this.coverUrl,
    this.height = 460,
    this.opacity = .45,
  });

  final String? coverUrl;
  final double height;

  /// Muqova foni shaffofligi (kitob sahifasi .45, pleyer kuchliroq).
  final double opacity;

  /// CSS `saturate(1.2)` matritsasi.
  static const List<double> _saturate = [
    1.1574, -0.1430, -0.0144, 0, 0, //
    -0.0426, 1.0570, -0.0144, 0, 0, //
    -0.0426, -0.1430, 1.1856, 0, 0, //
    0, 0, 0, 1, 0,
  ];

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final url = coverUrl;
    return SizedBox(
      height: height,
      width: double.infinity,
      child: ClipRect(
        child: Stack(
          fit: StackFit.expand,
          children: [
            if (url != null && url.startsWith('http'))
              RepaintBoundary(
                child: Opacity(
                  opacity: opacity,
                  child: Transform.scale(
                    scale: 1.3,
                    child: ImageFiltered(
                      imageFilter: ui.ImageFilter.compose(
                        outer: const ColorFilter.matrix(_saturate),
                        inner: ui.ImageFilter.blur(
                          sigmaX: 36,
                          sigmaY: 36,
                          tileMode: TileMode.decal,
                        ),
                      ),
                      child: CachedNetworkImage(
                        imageUrl: url,
                        cacheManager: AppImageCache.instance,
                        fit: BoxFit.cover,
                        // Kuchli xiralashtiriladi — kichik dekod yetarli.
                        memCacheWidth: 160,
                        fadeInDuration: const Duration(milliseconds: 150),
                        placeholderFadeInDuration: Duration.zero,
                        placeholder: (_, _) => const SizedBox.shrink(),
                        errorWidget: (_, _, _) => const SizedBox.shrink(),
                      ),
                    ),
                  ),
                ),
              ),
            DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    c.bg.withValues(alpha: 0),
                    c.bg.withValues(alpha: 0),
                    c.bg,
                  ],
                  stops: const [0, .3, 1],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Muqova ostidagi holat belgisi (`min-height:26; padding:0 10; 12/700`).
class BookBadge extends StatelessWidget {
  const BookBadge({
    super.key,
    required this.label,
    required this.background,
    required this.foreground,
  });

  final String label;
  final Color background;
  final Color foreground;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 26),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10),
          child: Center(
            widthFactor: 1,
            child: Text(
              label,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: foreground,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Muqova + belgi + nom + muallif (`padding:8px 24px 0; gap:8`).
class BookHero extends StatelessWidget {
  const BookHero({
    super.key,
    required this.coverUrl,
    required this.title,
    this.coverWidth = 180,
    this.coverHeight = 270,
    this.coverBadge,
    this.badge,
    this.author,
    this.onAuthor,
  });

  final String? coverUrl;
  final String title;
  final double coverWidth;
  final double coverHeight;

  /// Muqovaning o'ng-yuqori burchagidagi belgi (V2BookLocked: yong'oq).
  final Widget? coverBadge;
  final Widget? badge;
  final String? author;
  final VoidCallback? onAuthor;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.fromLTRB(24, 8, 24, 0),
      child: Column(
        children: [
          Stack(
            clipBehavior: Clip.none,
            children: [
              V2Cover(
                url: coverUrl,
                width: coverWidth,
                height: coverHeight,
                radius: 14,
                shadow: AppShadows.cover(c.isDark),
              ),
              if (coverBadge != null)
                Positioned(right: -10, top: -10, child: coverBadge!),
            ],
          ),
          if (badge != null) ...[const SizedBox(height: 18), badge!],
          const SizedBox(height: 8),
          Text(
            title,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 24,
              height: 30 / 24,
              fontWeight: FontWeight.w800,
              color: c.ink,
            ),
          ),
          if (author != null && author!.isNotEmpty) ...[
            const SizedBox(height: 8),
            Semantics(
              button: onAuthor != null,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: onAuthor,
                child: Text(
                  author!,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w600,
                    color: c.primary,
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// V2BookLocked: muqova burchagidagi oltin yong'oq (44 + 3px bg chegara).
class BookPremiumCoverBadge extends StatelessWidget {
  const BookPremiumCoverBadge({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      width: 50,
      height: 50,
      decoration: BoxDecoration(
        color: c.accentSoft,
        shape: BoxShape.circle,
        border: Border.all(color: c.bg, width: 3),
      ),
      alignment: Alignment.center,
      child: SvgPicture.asset(
        'assets/icons/premium.svg',
        width: 30,
        height: 26,
        fit: BoxFit.contain,
      ),
    );
  }
}

class BookFormatTab {
  const BookFormatTab({
    required this.icon,
    required this.title,
    this.subtitle,
    this.selected = false,
    this.disabled = false,
    this.onTap,
  });

  final AppIconData icon;
  final String title;
  final String? subtitle;
  final bool selected;
  final bool disabled;
  final VoidCallback? onTap;
}

/// Format tanlagich (`margin:16px 20px 0; padding:4; r18; gap:4`).
class BookFormatSwitch extends StatelessWidget {
  const BookFormatSwitch({super.key, required this.left, required this.right});

  final BookFormatTab left;
  final BookFormatTab right;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      margin: const EdgeInsets.fromLTRB(20, 16, 20, 0),
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: c.surfaceSunken,
        borderRadius: BorderRadius.circular(18),
      ),
      child: Row(
        children: [
          Expanded(child: _FormatTabView(tab: left)),
          const SizedBox(width: 4),
          Expanded(child: _FormatTabView(tab: right)),
        ],
      ),
    );
  }
}

class _FormatTabView extends StatelessWidget {
  const _FormatTabView({required this.tab});

  final BookFormatTab tab;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final fg = tab.disabled
        ? c.inkMuted
        : (tab.selected ? c.ink : c.inkSoft);
    final subFg = tab.disabled
        ? c.inkMuted
        : (tab.selected ? c.inkSoft : c.inkMuted);
    return Semantics(
      button: true,
      selected: tab.selected,
      enabled: !tab.disabled,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: tab.disabled || tab.selected ? null : tab.onTap,
        child: Opacity(
          opacity: tab.disabled ? .75 : 1,
          child: AnimatedContainer(
            // Tanlov darhol almashadi (eski element so'nib "yonmasin").
            duration: Duration.zero,
            curve: Curves.easeOutCubic,
            constraints: const BoxConstraints(minHeight: 52),
            decoration: BoxDecoration(
              color: tab.selected ? c.surface : c.surface.withValues(alpha: 0),
              borderRadius: BorderRadius.circular(14),
              boxShadow: tab.selected ? AppShadows.card(c.isDark) : const [],
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                AppIcon(tab.icon, size: 22, color: fg),
                const SizedBox(width: 10),
                Flexible(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        tab.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 14,
                          height: 18 / 14,
                          fontWeight: FontWeight.w700,
                          color: fg,
                        ),
                      ),
                      if (tab.subtitle != null)
                        Text(
                          tab.subtitle!,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12,
                            height: 16 / 12,
                            fontWeight: FontWeight.w500,
                            color: subFg,
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class BookStat {
  const BookStat({required this.value, required this.label, this.star = false});

  final String value;
  final String label;

  /// Qiymat oldida oltin yulduz (reyting).
  final bool star;
}

/// Statistika qatori (`margin:18px 20px 0; r18; padding:12px 0`), ustunlar
/// orasida `border-left:1px var(--border)`.
class BookStatsGrid extends StatelessWidget {
  const BookStatsGrid({
    super.key,
    required this.stats,
    this.topMargin = 18,
    this.valueSize = 15,
    this.labelGap = 2,
  });

  final List<BookStat> stats;

  /// V2Author: `margin-top:20`, qiymat 16px, oraliq 0.
  final double topMargin;
  final double valueSize;
  final double labelGap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    if (stats.isEmpty) return const SizedBox.shrink();
    return Container(
      margin: EdgeInsets.fromLTRB(20, topMargin, 20, 0),
      padding: const EdgeInsets.symmetric(vertical: 12),
      decoration: BoxDecoration(
        color: c.surfaceSunken,
        borderRadius: BorderRadius.circular(18),
      ),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (var i = 0; i < stats.length; i++)
              Expanded(
                child: DecoratedBox(
                  decoration: i == 0
                      ? const BoxDecoration()
                      : BoxDecoration(
                          border: Border(left: BorderSide(color: c.border)),
                        ),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    child: Column(
                      children: [
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (stats[i].star) ...[
                              AppIcon(V2Icons.star, size: 14, color: c.gold),
                              const SizedBox(width: 3),
                            ],
                            Flexible(
                              child: Text(
                                stats[i].value,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: valueSize,
                                  fontWeight: FontWeight.w700,
                                  color: c.ink,
                                ),
                              ),
                            ),
                          ],
                        ),
                        SizedBox(height: labelGap),
                        Text(
                          stats[i].label,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: v2Cap(c, size: 11),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// "Kitob haqida": 4 qatorgacha tavsif, sig'masa "Batafsil", teglar.
class BookAboutSection extends StatefulWidget {
  const BookAboutSection({
    super.key,
    required this.title,
    required this.text,
    this.tags = const [],
    this.topPadding = 24,
    this.gap = 10,
    this.collapsedLines = 4,
  });

  final String title;
  final String text;
  final List<String> tags;
  final double topPadding;

  /// Bo'lim ichidagi oraliq (kitob: 10, muallif: 8).
  final double gap;
  final int collapsedLines;

  @override
  State<BookAboutSection> createState() => _BookAboutSectionState();
}

class _BookAboutSectionState extends State<BookAboutSection> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final style = TextStyle(
      fontSize: 15,
      height: 23 / 15,
      fontWeight: FontWeight.w400,
      color: c.inkSoft,
    );
    final children = <Widget>[V2SectionTitle(title: widget.title)];

    if (widget.text.isNotEmpty) {
      children.add(
        LayoutBuilder(
          builder: (context, constraints) {
            final painter = TextPainter(
              text: TextSpan(text: widget.text, style: style),
              maxLines: widget.collapsedLines,
              textDirection: Directionality.of(context),
              textScaler: MediaQuery.textScalerOf(context),
            )..layout(maxWidth: constraints.maxWidth);
            final overflows = painter.didExceedMaxLines;
            painter.dispose();
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  widget.text,
                  style: style,
                  maxLines: _expanded ? null : widget.collapsedLines,
                  overflow: _expanded
                      ? TextOverflow.visible
                      : TextOverflow.ellipsis,
                ),
                if (overflows && !_expanded) ...[
                  SizedBox(height: widget.gap),
                  Semantics(
                    button: true,
                    child: GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: () => setState(() => _expanded = true),
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(minHeight: 44),
                        child: Align(
                          alignment: Alignment.centerLeft,
                          widthFactor: 1,
                          child: Text(
                            LocaleKeys.v2book_more.tr(),
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w600,
                              color: c.primary,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            );
          },
        ),
      );
    }

    if (widget.tags.isNotEmpty) {
      children.add(
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [for (final t in widget.tags) _TagChip(label: t)],
        ),
      );
    }

    return Padding(
      padding: EdgeInsets.fromLTRB(20, widget.topPadding, 20, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) SizedBox(height: widget.gap),
            children[i],
          ],
        ],
      ),
    );
  }
}

/// `.chip` 32px varianti (13/600, surfaceSunken).
class _TagChip extends StatelessWidget {
  const _TagChip({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: c.surfaceSunken,
        borderRadius: BorderRadius.circular(999),
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 32),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Center(
            widthFactor: 1,
            child: Text(
              label,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: c.ink,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Muallif kartasi (`margin:22px 20px 0; padding:14; r18; outline`).
class BookAuthorCard extends StatelessWidget {
  const BookAuthorCard({
    super.key,
    required this.name,
    this.photoUrl,
    this.booksLabel,
    this.onTap,
  });

  final String name;
  final String? photoUrl;
  final String? booksLabel;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final radius = BorderRadius.circular(18);
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 22, 20, 0),
      child: Material(
        color: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: radius,
          side: BorderSide(color: c.outline),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(15),
            child: Row(
              children: [
                V2Avatar(
                  name: name,
                  size: 52,
                  photoUrl: photoUrl,
                  background: c.primarySoft,
                  foreground: c.primary,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(LocaleKeys.v2book_author_label.tr(), style: v2Over(c)),
                      Text(
                        name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: c.ink,
                        ),
                      ),
                      if (booksLabel != null)
                        Text(booksLabel!, style: v2Cap(c)),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                AppIcon(V2Icons.chevronRight, size: 20, color: c.inkMuted),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// "Sharh qoldiring va +15 yong'oq oling" (BookDetail: accentSoft, r18).
class ReviewRewardNudge extends StatelessWidget {
  const ReviewRewardNudge({super.key, required this.reward, this.onTap});

  final int reward;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final base = TextStyle(
      fontSize: 14,
      height: 20 / 14,
      fontWeight: FontWeight.w400,
      color: c.ink,
    );
    return Material(
      color: c.accentSoft,
      borderRadius: BorderRadius.circular(18),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          child: Row(
            children: [
              const AcornIcon(size: 24),
              const SizedBox(width: 12),
              Expanded(
                child: Text.rich(
                  TextSpan(
                    style: base,
                    children: v2Markup(
                      LocaleKeys.v2book_nudge.tr(args: ['$reward']),
                      bold: const TextStyle(fontWeight: FontWeight.w700),
                      accent: TextStyle(
                        fontWeight: FontWeight.w700,
                        color: c.accentStrong,
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              AppIcon(AppIcons.chevronRight, size: 18, color: c.accentStrong),
            ],
          ),
        ),
      ),
    );
  }
}

/// Kitob sahifasidagi bitta sharh kartasi (`padding:14; r18; surfaceSunken`).
class BookReviewPreviewCard extends StatelessWidget {
  const BookReviewPreviewCard({super.key, required this.review, this.onTap});

  final ReviewModel review;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final text = review.text?.trim() ?? '';
    return Material(
      color: c.surfaceSunken,
      borderRadius: BorderRadius.circular(18),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              V2ReviewAuthorRow(
                review: review,
                avatarBackground: c.surface,
              ),
              if (text.isNotEmpty) ...[
                const SizedBox(height: 8),
                Text(
                  text,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 14,
                    height: 20 / 14,
                    color: c.ink,
                  ),
                ),
              ],
              if (review.adminReply != null) ...[
                const SizedBox(height: 8),
                const AdminRepliedBadge(),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Sharh boshi: avatar 36 · ism (14/700) + sana (12/18) · yulduzlar.
class V2ReviewAuthorRow extends StatelessWidget {
  const V2ReviewAuthorRow({
    super.key,
    required this.review,
    required this.avatarBackground,
  });

  final ReviewModel review;
  final Color avatarBackground;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Row(
      children: [
        V2Avatar(
          name: review.userName,
          size: 36,
          background: avatarBackground,
          foreground: c.inkSoft,
          fontSize: 13,
          fontWeight: FontWeight.w700,
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                review.userName,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: c.ink,
                ),
              ),
              // O'z sharhi moderatsiyada / rad etilgan bo'lsa — sana yonida
              // holat (PRE moderatsiya: tasdiqlanguncha faqat egasiga ko'rinadi).
              Text.rich(
                TextSpan(
                  text: v2RelativeTime(review.createdAt),
                  children: [
                    if (review.isPending || review.isRejected)
                      TextSpan(
                        text: ' · ${review.isPending ? LocaleKeys.v2review_status_pending.tr() : LocaleKeys.v2review_status_rejected.tr()}',
                        style: TextStyle(
                          fontWeight: FontWeight.w600,
                          color: review.isPending
                              ? c.accentStrong
                              : c.errorStrong,
                        ),
                      ),
                  ],
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: v2Cap(c, size: 12),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        V2Stars(filled: review.rating.round().clamp(0, 5)),
      ],
    );
  }
}

/// "Sharhlar" bo'limi: sarlavha + (mukofot taklifi) + birinchi sharh.
class BookReviewsPreview extends StatelessWidget {
  const BookReviewsPreview({
    super.key,
    required this.reviews,
    required this.loading,
    this.failed = false,
    this.onRetry,
    this.nudge,
    this.onSeeAll,
    this.onReviewTap,
  });

  final List<ReviewModel> reviews;
  final bool loading;

  /// Sharhlarni yuklab bo'lmadi — "Hali sharh yo'q" emas, xato + qayta urinish.
  final bool failed;
  final VoidCallback? onRetry;
  final Widget? nudge;
  final VoidCallback? onSeeAll;
  final ValueChanged<ReviewModel>? onReviewTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final children = <Widget>[
      V2SectionTitle(
        title: LocaleKeys.v2book_reviews.tr(),
        action: LocaleKeys.v2book_see_all.tr(),
        onAction: onSeeAll,
      ),
      ?nudge,
      if (reviews.isNotEmpty)
        BookReviewPreviewCard(
          review: reviews.first,
          onTap: onReviewTap == null ? null : () => onReviewTap!(reviews.first),
        )
      else if (loading)
        const SizedBox(
          height: 64,
          child: Center(
            child: SizedBox(
              width: 22,
              height: 22,
              child: CircularProgressIndicator(strokeWidth: 2),
            ),
          ),
        )
      else if (failed)
        Row(
          children: [
            Expanded(
              child: Text(
                LocaleKeys.v2review_load_error.tr(),
                style: v2Cap(c, size: 14),
              ),
            ),
            if (onRetry != null) ...[
              const SizedBox(width: 12),
              AppButton.soft(
                label: LocaleKeys.v2book_retry.tr(),
                onPressed: onRetry,
                expand: false,
              ),
            ],
          ],
        )
      else
        Text(LocaleKeys.v2book_no_reviews.tr(), style: v2Cap(c, size: 14)),
    ];
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 22, 20, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const SizedBox(height: 12),
            children[i],
          ],
        ],
      ),
    );
  }
}

class BookShelfItem {
  const BookShelfItem({required this.id, required this.title, this.coverUrl});

  final String id;
  final String title;
  final String? coverUrl;
}

/// "O'xshash kitoblar" / "Shu muallifdan": 108x162 muqovalar, gap 14.
class BookShelfSection extends StatelessWidget {
  const BookShelfSection({
    super.key,
    required this.title,
    required this.items,
    required this.onTap,
  });

  final String title;
  final List<BookShelfItem> items;
  final ValueChanged<BookShelfItem> onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final textBlock = MediaQuery.textScalerOf(context).scale(13) * (17 / 13) * 2;
    return Padding(
      padding: const EdgeInsets.only(top: 22),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: V2SectionTitle(title: title),
          ),
          const SizedBox(height: 12),
          SizedBox(
            height: 162 + 6 + textBlock + 2,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 20),
              itemCount: items.length,
              separatorBuilder: (_, _) => const SizedBox(width: 14),
              itemBuilder: (context, i) {
                final b = items[i];
                return GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () => onTap(b),
                  child: SizedBox(
                    width: 108,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        V2Cover(
                          url: b.coverUrl,
                          width: 108,
                          height: 162,
                          radius: 10,
                          shadow: AppShadows.card(c.isDark),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          b.title,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 13,
                            height: 17 / 13,
                            fontWeight: FontWeight.w600,
                            color: c.ink,
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

enum BookChapterState { done, current, upcoming }

class BookChapterRow {
  const BookChapterRow({
    required this.number,
    required this.title,
    required this.label,
    required this.trailing,
    required this.state,
  });

  final int number;
  final String title;
  final String label;
  final String trailing;
  final BookChapterState state;
}

/// "Boblar" / "Mundarija": joriy bob atrofidagi 3 qator (`min-height:56`).
class BookChaptersSection extends StatelessWidget {
  const BookChaptersSection({
    super.key,
    required this.title,
    required this.total,
    required this.rows,
    this.onSeeAll,
    this.onRowTap,
  });

  final String title;
  final int total;
  final List<BookChapterRow> rows;
  final VoidCallback? onSeeAll;
  final ValueChanged<BookChapterRow>? onRowTap;

  @override
  Widget build(BuildContext context) {
    final children = <Widget>[
      V2SectionTitle(
        title: title,
        // To'liq ro'yxat oynasida (onSeeAll yo'q) "Barchasi" ko'rsatilmaydi.
        action: onSeeAll == null
            ? null
            : LocaleKeys.v2book_see_all_n.tr(args: ['$total']),
        onAction: onSeeAll,
      ),
      for (final r in rows) _ChapterRowView(row: r, onTap: onRowTap),
    ];
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 22, 20, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const SizedBox(height: 6),
            children[i],
          ],
        ],
      ),
    );
  }
}

class _ChapterRowView extends StatelessWidget {
  const _ChapterRowView({required this.row, this.onTap});

  final BookChapterRow row;
  final ValueChanged<BookChapterRow>? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final current = row.state == BookChapterState.current;
    final circleBg = current ? c.primaryStrong : c.surfaceSunken;
    final circleFg = switch (row.state) {
      BookChapterState.done => c.successStrong,
      BookChapterState.current => Colors.white,
      BookChapterState.upcoming => c.inkSoft,
    };
    return InkWell(
      onTap: onTap == null ? null : () => onTap!(row),
      child: Container(
        constraints: const BoxConstraints(minHeight: 56),
        decoration: BoxDecoration(
          border: Border(bottom: BorderSide(color: c.outline)),
        ),
        child: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(color: circleBg, shape: BoxShape.circle),
              alignment: Alignment.center,
              child: Text(
                row.number.toString().padLeft(2, '0'),
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: circleFg,
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    row.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: current ? FontWeight.w700 : FontWeight.w500,
                      color: current ? c.primary : c.ink,
                    ),
                  ),
                  Text(row.label, style: v2Cap(c, size: 12)),
                ],
              ),
            ),
            const SizedBox(width: 12),
            Text(row.trailing, style: v2Cap(c)),
          ],
        ),
      ),
    );
  }
}

/// V2BookLocked kartasi (`margin:18px 20px 0; padding:16; r20; accentSoft`).
class BookLockedCard extends StatelessWidget {
  const BookLockedCard({
    super.key,
    required this.title,
    required this.body,
    required this.actionLabel,
    required this.onAction,
    this.loading = false,
    this.secondaryLabel,
    this.onSecondary,
  });

  final String title;
  final String body;
  final String actionLabel;
  final VoidCallback? onAction;
  final bool loading;
  final String? secondaryLabel;
  final VoidCallback? onSecondary;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Container(
      margin: const EdgeInsets.fromLTRB(20, 18, 20, 0),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: c.accentSoft,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: c.surface,
                  shape: BoxShape.circle,
                ),
                alignment: Alignment.center,
                child: AppIcon(V2Icons.lock, size: 20, color: c.accentStrong),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        fontSize: 16,
                        height: 21 / 16,
                        fontWeight: FontWeight.w700,
                        color: c.ink,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      body,
                      style: TextStyle(
                        fontSize: 14,
                        height: 19 / 14,
                        color: c.inkSoft,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          V2PillButton(
            onPressed: onAction,
            loading: loading,
            label: actionLabel,
            background: c.accent,
            foreground: const Color(0xFF1F1300),
          ),
          if (secondaryLabel != null) ...[
            const SizedBox(height: 12),
            V2PillButton(
              onPressed: onSecondary,
              label: secondaryLabel,
              background: Colors.transparent,
              foreground: c.ink,
              border: BorderSide(color: c.border, width: 1.5),
              minHeight: 44,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              fontSize: 15,
              fontWeight: FontWeight.w600,
            ),
          ],
        ],
      ),
    );
  }
}
