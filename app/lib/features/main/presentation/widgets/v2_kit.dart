import 'dart:math' as math;

import 'package:cached_network_image/cached_network_image.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

import '../../../ebook_listen/presentation/widgets/listen_format.dart';
import '../../../../core/localization/locale_keys.g.dart';
import '../../../../core/network/app_image_cache.dart';
import '../../../../core/services/review_mode_service.dart';
import '../../../../core/theme/app_palette.dart';
import '../../../../core/theme/app_tokens.dart';
import '../../../../core/ui/app_icon.dart';
import '../../../../injection_container.dart';
import '../../../catalog/data/models/book_model.dart';
import '../../../gamification/presentation/widgets/gamification_atoms.dart';

// ─────────────────────────────────────────────────────────────────────────────
// v2 "Asosiy" / "Qidiruv" / "Barchasi" uchun umumiy kichik qismlar.
// Dizayn (CSS) qiymatlari 1:1: px → logical px, rang — faqat `context.c`.
// ─────────────────────────────────────────────────────────────────────────────

/// Dizayndagi iPhone status bar balandligi (top padding'lar shundan sanaladi:
/// `padding-top: 60px` = 47 + 13).
const double kDesignStatusBar = 47;

/// CSS shrifti → Flutter. [lineHeight] — px (CSS `line-height`); leading CSS
/// kabi matnning tepasi va pastiga teng bo'linadi.
TextStyle v2Text(
  double size,
  double lineHeight, {
  FontWeight weight = FontWeight.w400,
  Color? color,
  double letterSpacing = 0,
}) {
  return TextStyle(
    fontFamily: 'Inter',
    fontSize: size,
    height: lineHeight / size,
    fontWeight: weight,
    color: color,
    letterSpacing: letterSpacing,
    leadingDistribution: TextLeadingDistribution.even,
  );
}

/// CSS `line-height: normal` (Inter ≈ 1.21).
double v2Normal(double size) => (size * 1.21).roundToDouble();

/// Dizayndagi doimiy (ikki rejimda bir xil) ranglar — token emas, chunki
/// dizaynda ham literal hex: hero kartadagi yozuvlar va muqova ustidagi qatlam.
class V2Literal {
  V2Literal._();

  /// Hero (to'q ko'k) ustidagi asosiy matn.
  static const Color heroInk = Color(0xFFF2F4F7);

  /// Hero ustidagi overline va progress ("TINGLASHDA DAVOM ETING").
  static const Color heroAccent = Color(0xFF9DBBF5);

  /// Hero ustidagi ikkilamchi matn ("1-bob · 0:59 qoldi").
  static const Color heroSoft = Color(0xFFB8C2D6);

  /// Hero ustidagi oq "Tinglash" tugmasi ichidagi ikonka.
  static const Color heroIcon = Color(0xFF13264F);

  /// Muqova ustidagi audio nishoni foni — rgba(15,17,21,.62).
  static const Color coverBadge = Color(0x9E0F1115);

  /// "Obunada" muqova nishoni foni — rgba(15,17,21,.66).
  static const Color coverBadgeStrong = Color(0xA80F1115);
}

// ── Muqova ─────────────────────────────────────────────────────────────────

/// Kitob muqovasi (tarmoq URL yoki asset). Radius va `shadowCard` dizayndan.
/// [width]/[height] berilmasa — ota-ona (masalan `AspectRatio`) o'lchami.
class V2Cover extends StatelessWidget {
  const V2Cover({
    super.key,
    required this.url,
    this.width,
    this.height,
    this.radius = AppRadius.sm,
    this.shadow = true,
  });

  final String? url;
  final double? width;
  final double? height;
  final double radius;
  final bool shadow;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final src = url?.trim() ?? '';
    final r = BorderRadius.circular(radius);

    Widget fallback() => ColoredBox(
      color: c.surfaceSunken,
      child: Center(child: AppIcon(AppIcons.book, size: 24, color: c.inkMuted)),
    );

    Widget image;
    if (src.startsWith('http')) {
      final dpr = MediaQuery.devicePixelRatioOf(context);
      final w = width;
      image = CachedNetworkImage(
        imageUrl: src,
        cacheManager: AppImageCache.instance,
        fit: BoxFit.cover,
        memCacheWidth: (w != null && w.isFinite && w > 0)
            ? (w * dpr).round()
            : null,
        fadeInDuration: const Duration(milliseconds: 100),
        placeholderFadeInDuration: Duration.zero,
        placeholder: (_, _) => ColoredBox(color: c.surfaceSunken),
        errorWidget: (_, _, _) => fallback(),
      );
    } else if (src.isNotEmpty) {
      image = Image.asset(
        src,
        fit: BoxFit.cover,
        errorBuilder: (_, _, _) => fallback(),
      );
    } else {
      image = fallback();
    }

    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        borderRadius: r,
        boxShadow: shadow ? AppShadows.card(c.isDark) : null,
      ),
      child: ClipRRect(
        borderRadius: r,
        child: SizedBox.expand(child: image),
      ),
    );
  }
}

/// Muqova ustidagi dumaloq audio belgisi (yarim shaffof qora, oq ikonka).
class V2CoverAudioBadge extends StatelessWidget {
  const V2CoverAudioBadge({super.key, this.size = 28, this.iconSize = 16});

  final double size;
  final double iconSize;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: LocaleKeys.v2home_audiobook_a11y.tr(),
      child: Container(
        width: size,
        height: size,
        decoration: const BoxDecoration(
          color: V2Literal.coverBadge,
          shape: BoxShape.circle,
        ),
        alignment: Alignment.center,
        child: AppIcon(
          AppIcons.headphones,
          size: iconSize,
          color: Colors.white,
        ),
      ),
    );
  }
}

// ── Bo'lim sarlavhasi ───────────────────────────────────────────────────────

/// `h2` (20/26 · 700) + ixtiyoriy "Barchasi ›" havolasi (44px balandlik).
class V2SectionHeader extends StatelessWidget {
  const V2SectionHeader({
    super.key,
    required this.title,
    this.onSeeAll,
    this.titleColor,
    this.reserveSeeAll = false,
  });

  final String title;
  final VoidCallback? onSeeAll;
  final Color? titleColor;

  /// Skeletda: "Barchasi" havolasi hali yo'q, lekin uning balandligi (44)
  /// band qilinadi — kontent kelganda sarlavha va pastdagi bloklar
  /// ~18 px pastga sakramasin.
  final bool reserveSeeAll;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: ConstrainedBox(
        constraints: BoxConstraints(
          minHeight: onSeeAll == null && reserveSeeAll ? 44 : 0,
        ),
        child: Row(
          children: [
            Expanded(
              child: Semantics(
                header: true,
                child: Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: v2Text(
                    20,
                    26,
                    weight: FontWeight.w700,
                    color: titleColor ?? c.ink,
                  ),
                ),
              ),
            ),
            if (onSeeAll != null) ...[
              const SizedBox(width: 12),
              V2SeeAllLink(onTap: onSeeAll!),
            ],
          ],
        ),
      ),
    );
  }
}

class V2SeeAllLink extends StatelessWidget {
  const V2SeeAllLink({super.key, required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      button: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 44),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                LocaleKeys.v2home_see_all.tr(),
                style: v2Text(
                  14,
                  v2Normal(14),
                  weight: FontWeight.w600,
                  color: c.primary,
                ),
              ),
              const SizedBox(width: 2),
              AppIcon(AppIcons.chevronRight, size: 18, color: c.primary),
            ],
          ),
        ),
      ),
    );
  }
}

// ── Chip va tugmalar ────────────────────────────────────────────────────────

/// Filtr chip: 40px pill, 14/600; ikonkali bo'lsa padding 14, ikonka 16.
class V2FilterChip extends StatelessWidget {
  const V2FilterChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onTap,
    this.icon,
  });

  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final AppIconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final bg = selected ? c.primaryStrong : c.surfaceSunken;
    final fg = selected ? c.onPrimary : c.ink;
    return Semantics(
      button: true,
      selected: selected,
      child: Material(
        color: bg,
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 40),
            child: Padding(
              padding: EdgeInsets.symmetric(
                horizontal: icon != null ? 14 : 16,
                vertical: 10,
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (icon != null) ...[
                    AppIcon(icon!, size: 16, color: fg),
                    const SizedBox(width: 6),
                  ],
                  Text(
                    label,
                    maxLines: 1,
                    style: v2Text(
                      14,
                      v2Normal(14),
                      weight: FontWeight.w600,
                      color: fg,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Gorizontal aylanadigan chip qatori (padding 0 20, gap 8).
class V2ChipRow extends StatelessWidget {
  const V2ChipRow({
    super.key,
    required this.children,
    this.padding = const EdgeInsets.symmetric(horizontal: 20),
  });

  final List<Widget> children;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: padding,
      child: Row(
        children: [
          for (var i = 0; i < children.length; i++) ...[
            if (i > 0) const SizedBox(width: 8),
            children[i],
          ],
        ],
      ),
    );
  }
}

/// Matnli pill tugma (aniq o'lcham, rang va shrift bilan).
class V2PillButton extends StatelessWidget {
  const V2PillButton({
    super.key,
    required this.label,
    required this.onTap,
    required this.background,
    required this.foreground,
    this.minHeight = 40,
    this.horizontalPadding = 14,
    this.textStyle,
    this.icon,
    this.iconSize = 16,
    this.iconGap = 6,
    this.expand = false,
  });

  final String label;
  final VoidCallback? onTap;
  final Color background;
  final Color foreground;
  final double minHeight;
  final double horizontalPadding;
  final TextStyle? textStyle;
  final AppIconData? icon;
  final double iconSize;
  final double iconGap;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final style =
        (textStyle ?? v2Text(14, v2Normal(14), weight: FontWeight.w600))
            .copyWith(color: foreground);
    return Semantics(
      button: true,
      child: Material(
        color: background,
        shape: const StadiumBorder(),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: BoxConstraints(
              minHeight: minHeight,
              minWidth: expand ? double.infinity : 0,
            ),
            child: Padding(
              padding: EdgeInsets.symmetric(horizontal: horizontalPadding),
              child: Row(
                mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  if (icon != null) ...[
                    AppIcon(icon!, size: iconSize, color: foreground),
                    SizedBox(width: iconGap),
                  ],
                  Flexible(
                    child: Text(
                      label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: style,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Dumaloq ikonka tugmasi (aniq diametr, fon va ikonka o'lchami bilan).
class V2RoundButton extends StatelessWidget {
  const V2RoundButton({
    super.key,
    required this.icon,
    required this.onTap,
    required this.tooltip,
    required this.background,
    required this.foreground,
    this.size = 44,
    this.iconSize = 20,
    this.shadow,
  });

  final AppIconData icon;
  final VoidCallback? onTap;
  final String tooltip;
  final Color background;
  final Color foreground;
  final double size;
  final double iconSize;
  final List<BoxShadow>? shadow;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: tooltip,
      excludeSemantics: true,
      child: DecoratedBox(
        decoration: BoxDecoration(shape: BoxShape.circle, boxShadow: shadow),
        child: Material(
          color: background,
          shape: const CircleBorder(),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: SizedBox(
              width: size,
              height: size,
              child: Center(
                child: AppIcon(icon, size: iconSize, color: foreground),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

// ── Kitob ma'lumoti yorliqlari ──────────────────────────────────────────────

/// Kirish modeli yorlig'i: obuna → 🌰 "Obunada", bepul → "Bepul",
/// sotuv → narx (backenddan).
class V2AccessLabel extends StatelessWidget {
  const V2AccessLabel({super.key, required this.book});

  final CatalogBookModel book;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    // Reader App rejimi (iOS review / US): narx va "Obunada" yorlig'i
    // ko'rsatilmaydi (book_details bilan bir xil — bepul kitob "Bepul"
    // bo'lib qolaveradi, chunki reader rejimida hammasi o'qish uchun ochiq).
    final hidden = sl<ReviewModeService>().isPaymentHidden;
    if (book.isSubscription) {
      if (hidden) return const SizedBox.shrink();
      return Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const AcornIcon(size: 14),
          const SizedBox(width: 3),
          Text(
            LocaleKeys.v2home_in_subscription.tr(),
            style: v2Text(
              12,
              16,
              weight: FontWeight.w700,
              color: c.accentStrong,
            ),
          ),
        ],
      );
    }
    if (book.isPurchase && book.price != null) {
      if (hidden) return const SizedBox.shrink();
      return Text(
        LocaleKeys.v2home_price.tr(args: [formatThousands(book.price!)]),
        style: v2Text(12, 16, weight: FontWeight.w700, color: c.primary),
      );
    }
    return Text(
      LocaleKeys.v2home_free.tr(),
      style: v2Text(12, 16, weight: FontWeight.w700, color: c.successStrong),
    );
  }
}

/// ★ 4.76 — reyting (0 bo'lsa ko'rsatilmaydi).
class V2Rating extends StatelessWidget {
  const V2Rating({
    super.key,
    required this.rating,
    this.size = 13,
    this.lineHeight = 18,
    this.iconSize = 14,
    this.gap = 4,
    this.weight = FontWeight.w600,
    this.color,
  });

  final double rating;
  final double size;
  final double lineHeight;
  final double iconSize;
  final double gap;
  final FontWeight weight;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        AppIcon(AppIcons.star, size: iconSize, color: c.accent),
        SizedBox(width: gap),
        Text(
          formatRating(rating),
          style: v2Text(
            size,
            lineHeight,
            weight: weight,
            color: color ?? c.inkSoft,
          ),
        ),
      ],
    );
  }
}

// ── Formatlash ──────────────────────────────────────────────────────────────

/// 4.76 → "4.76", 4.8 → "4.8", 4 → "4.0" (backend "4.80" qatori kabi).
String formatRating(double r) {
  final s = r.toStringAsFixed(2);
  return s.endsWith('0') ? s.substring(0, s.length - 1) : s;
}

/// Sekund → aniq vaqt, pleyer va kitob sahifasi bilan bir xil: "1 soat
/// 49 daq", "2 soat", "6 daq 30 son", "24 son" (ilgari 24 s → "1 daq").
String formatListenDuration(int seconds) => ListenFormat.exact(seconds);

/// Pleyer vaqti: "0:16", "12:05", "1:02:03".
String formatClock(Duration d) {
  final s = d.inSeconds.abs();
  final h = s ~/ 3600;
  final m = (s % 3600) ~/ 60;
  final sec = s % 60;
  final ss = sec.toString().padLeft(2, '0');
  if (h > 0) return '$h:${m.toString().padLeft(2, '0')}:$ss';
  return '$m:$ss';
}

/// Audio nashrining davomiyligi (sekund) yoki null.
int? audioSecondsOf(CatalogBookModel b) => b.audioEdition?.durationSeconds;

// ── Uzuq chiziqli chegaralar ────────────────────────────────────────────────

/// `border: 2px dashed` doira (kunlik maqsad — bugun).
class DashedCirclePainter extends CustomPainter {
  DashedCirclePainter({
    required this.color,
    this.strokeWidth = 2,
    this.dash = 6,
    this.gap = 4,
  });

  final Color color;
  final double strokeWidth;
  final double dash;
  final double gap;

  @override
  void paint(Canvas canvas, Size size) {
    final r = (math.min(size.width, size.height) - strokeWidth) / 2;
    final center = size.center(Offset.zero);
    final circumference = 2 * math.pi * r;
    final count = math.max(1, (circumference / (dash + gap)).round());
    final step = 2 * math.pi / count;
    final sweep = step * dash / (dash + gap);
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth;
    final rect = Rect.fromCircle(center: center, radius: r);
    for (var i = 0; i < count; i++) {
      canvas.drawArc(rect, -math.pi / 2 + i * step, sweep, false, paint);
    }
  }

  @override
  bool shouldRepaint(DashedCirclePainter old) =>
      old.color != color || old.strokeWidth != strokeWidth;
}

/// Yumaloq to'rtburchak `border: Npx dashed`.
class DashedRRectPainter extends CustomPainter {
  DashedRRectPainter({
    required this.color,
    required this.radius,
    this.strokeWidth = 1.5,
    this.dash = 5,
    this.gap = 4,
  });

  final Color color;
  final double radius;
  final double strokeWidth;
  final double dash;
  final double gap;

  @override
  void paint(Canvas canvas, Size size) {
    final inset = strokeWidth / 2;
    final rrect = RRect.fromRectAndRadius(
      Rect.fromLTWH(
        inset,
        inset,
        size.width - strokeWidth,
        size.height - strokeWidth,
      ),
      Radius.circular(math.max(0, radius - inset)),
    );
    final path = Path()..addRRect(rrect);
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth;
    for (final metric in path.computeMetrics()) {
      var d = 0.0;
      while (d < metric.length) {
        final end = math.min(d + dash, metric.length);
        canvas.drawPath(metric.extractPath(d, end), paint);
        d += dash + gap;
      }
    }
  }

  @override
  bool shouldRepaint(DashedRRectPainter old) =>
      old.color != color || old.radius != radius;
}
